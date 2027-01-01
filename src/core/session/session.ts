import { applyChanges, reverseChanges } from '../commands/changes.ts';
import { runCommand } from '../commands/run-command.ts';
import type { DocumentCommand } from '../commands/types.ts';
import { DEFAULT_LIMITS, type Limits } from '../limits.ts';
import { createRandomId, type IdGenerator } from '../model/ids.ts';
import type { DocumentData, NodeId } from '../model/node.ts';
import { readDocument } from '../model/read.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';
import type { Failure, Issue } from '../result.ts';
import type { DocumentEvent, DocumentListener, EditEvent, LoadEvent } from './events.ts';
import { History, type HistoryEntry } from './history.ts';
import { Publisher } from './publisher.ts';

export interface SessionOptions {
  readonly limits?: Partial<Limits>;
  readonly createId?: IdGenerator;
  /**
   * Receives errors thrown by listeners. By default they become unhandled promise rejections, so
   * that they show up in the browser console or stop a Node.js process. So does an error that is
   * thrown here.
   */
  readonly onListenerError?: (error: unknown) => void;
}

export interface ChangeOptions {
  /** Names the source of the change, so that a listener can recognize its own changes. */
  readonly origin?: string;
}

export interface LoadOptions extends ChangeOptions {
  /** The data was never saved, for example because it was recovered after a crash. */
  readonly unsaved?: boolean;
}

export interface ExecuteOptions extends ChangeOptions {
  /** Describes the edit, for example for an undo menu. */
  readonly label?: string;
  /** Rejects the command when the document has changed since this revision. */
  readonly expectedRevision?: number;
}

export interface WithdrawOptions extends ChangeOptions {
  /** The `revision` of the edit to take back. Nothing happens when another change came after it. */
  readonly expectedRevision?: number;
}

export interface ExecuteSuccess {
  readonly ok: true;
  /** False when the command had no effect. Then no revision, history entry or event was made. */
  readonly changed: boolean;
  /** Right after this command. A listener may have changed the document again since. */
  readonly revision: number;
  /** The top node of each added node or branch, in command order. */
  readonly created: readonly NodeId[];
}

export interface LoadSuccess {
  readonly ok: true;
  /** Right after loading. A listener may have changed the document since. */
  readonly revision: number;
}

export interface PendingSave {
  /** The content to write. */
  readonly document: DocumentSnapshot;
  /** Call after the content was written. Later edits stay unsaved. */
  confirm(): void;
}

export type SessionResult = { readonly ok: true; readonly session: DocumentSession } | Failure;

/** What an event adds to the values that every commit provides. */
type EventDetails =
  | Pick<EditEvent, 'type' | 'origin' | 'transactionId' | 'label' | 'changes'>
  | Pick<LoadEvent, 'type' | 'origin'>;

/** Checks the data and opens a session with it. */
export function createSession(data: DocumentData, options: SessionOptions = {}): SessionResult {
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  const { value: document, issues } = readDocument(data, limits);
  return issues
    ? invalidDocument(issues)
    : { ok: true, session: new DocumentSession(document, limits, options) };
}

/** Owns one open document, its undo history and its saved state. All methods are synchronous. */
export class DocumentSession {
  readonly #limits: Limits;
  readonly #createId: IdGenerator;
  readonly #history: History;
  readonly #publisher: Publisher<DocumentEvent>;

  #document: DocumentSnapshot;
  #revision = 0;
  #lastTransactionId = 0;

  // Each content that an edit or load produces gets a number; undo and redo return to old numbers.
  #lastState = 0;
  #state = 0;
  /** Undefined when no content that this session has had is saved. */
  #savedState: number | undefined = 0;
  #loadCount = 0;

  /** Use `createSession`. */
  constructor(document: DocumentSnapshot, limits: Limits, options: SessionOptions) {
    this.#document = document;
    this.#limits = limits;
    this.#createId = options.createId ?? createRandomId;
    this.#history = new History(limits);
    this.#publisher = new Publisher(options.onListenerError);
  }

  get document(): DocumentSnapshot {
    return this.#document;
  }

  /** Increases with every change, including undo, redo and load. */
  get revision(): number {
    return this.#revision;
  }

  get canUndo(): boolean {
    return this.#history.nextUndo !== undefined;
  }

  get canRedo(): boolean {
    return this.#history.nextRedo !== undefined;
  }

  get undoLabel(): string | undefined {
    return this.#history.nextUndo?.label;
  }

  get redoLabel(): string | undefined {
    return this.#history.nextRedo?.label;
  }

  /** Whether the content differs from what was loaded or last saved. */
  get hasUnsavedChanges(): boolean {
    return this.#state !== this.#savedState;
  }

  execute(command: DocumentCommand, options: ExecuteOptions = {}): ExecuteSuccess | Failure {
    const { expectedRevision, label, origin } = options;
    if (expectedRevision !== undefined && expectedRevision !== this.#revision) {
      const message = 'The document has changed in the meantime.';
      return { ok: false, error: { code: 'revision-conflict', message } };
    }
    const context = { limits: this.#limits, createId: this.#createId };
    const result = runCommand(this.#document, command, context);
    if (!result.ok) return result;

    const { document, changes, created } = result;
    if (changes.length === 0) {
      return { ok: true, changed: false, revision: this.#revision, created };
    }
    const entry: HistoryEntry = {
      transactionId: ++this.#lastTransactionId,
      label,
      changes,
      stateBefore: this.#state,
      stateAfter: ++this.#lastState,
    };
    this.#history.add(entry);
    const { transactionId, stateAfter } = entry;
    const details = { type: 'edit', origin, transactionId, label, changes } as const;
    const revision = this.#commit(document, stateAfter, details);
    return { ok: true, changed: true, revision, created };
  }

  /** Reverts the last edit. Returns false when there is none. */
  undo({ origin }: ChangeOptions = {}): boolean {
    const entry = this.#history.nextUndo;
    if (!entry) return false;
    this.#revert(entry, () => this.#history.markUndone(), origin);
    return true;
  }

  /**
   * Takes the last edit back as if it had never been made: it cannot be redone, and what could be
   * redone before it can be redone again. Listeners receive an `undo` event. Only possible directly
   * after the edit; returns false when anything else has changed the document since. If that may have
   * been another edit, tell with `expectedRevision` which one is meant.
   */
  withdraw({ origin, expectedRevision = this.#revision }: WithdrawOptions = {}): boolean {
    const entry = this.#history.nextWithdrawal;
    if (!entry || expectedRevision !== this.#revision) return false;
    this.#revert(entry, () => this.#history.markWithdrawn(), origin);
    return true;
  }

  /** Repeats the last undone edit exactly, with the same IDs. Returns false when there is none. */
  redo({ origin }: ChangeOptions = {}): boolean {
    const entry = this.#history.nextRedo;
    if (!entry) return false;
    const { transactionId, label, changes, stateAfter } = entry;
    const document = applyChanges(this.#document, changes);
    this.#history.markRedone();
    this.#commit(document, stateAfter, { type: 'redo', origin, transactionId, label, changes });
    return true;
  }

  /** Replaces the document and starts a new history. Invalid data changes nothing. */
  load(data: DocumentData, { origin, unsaved = false }: LoadOptions = {}): LoadSuccess | Failure {
    const { value: document, issues } = readDocument(data, this.#limits);
    if (issues) return invalidDocument(issues);
    this.#history.clear();
    this.#loadCount += 1;
    const state = ++this.#lastState;
    this.#savedState = unsaved ? undefined : state;
    return { ok: true, revision: this.#commit(document, state, { type: 'load', origin }) };
  }

  /**
   * Starts saving the current content. Only `confirm` marks it as saved, so a failed or canceled
   * save needs no further action. It has no effect after another document was loaded.
   */
  prepareSave(): PendingSave {
    const state = this.#state;
    const loadCount = this.#loadCount;
    return {
      document: this.#document,
      confirm: () => {
        if (this.#loadCount === loadCount) this.#savedState = state;
      },
    };
  }

  /**
   * Calls the listener once for every change, in order. A listener may edit the document: the edit
   * is applied at once, and its event follows when all listeners have received the current one.
   * Returns a function that ends the subscription.
   */
  subscribe(listener: DocumentListener): () => void {
    return this.#publisher.subscribe(listener);
  }

  #revert(entry: HistoryEntry, updateHistory: () => void, origin: string | undefined): void {
    const { transactionId, label, stateBefore } = entry;
    const changes = reverseChanges(entry.changes);
    const document = applyChanges(this.#document, changes);
    updateHistory();
    this.#commit(document, stateBefore, { type: 'undo', origin, transactionId, label, changes });
  }

  /** Returns the revision that it has made. Listeners may already have made later ones. */
  #commit(document: DocumentSnapshot, state: number, details: EventDetails): number {
    const previousDocument = this.#document;
    const previousRevision = this.#revision;
    this.#document = document;
    this.#state = state;
    const revision = ++this.#revision;
    this.#publisher.publish(
      Object.freeze({ ...details, document, previousDocument, revision, previousRevision }),
    );
    return revision;
  }
}

function invalidDocument(issues: readonly Issue[]): Failure {
  const message = 'The data is not a valid document.';
  return { ok: false, error: { code: 'invalid-document', message, issues } };
}
