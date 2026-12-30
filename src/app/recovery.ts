import type { DocumentSession, DocumentSnapshot } from '../core/index.ts';
import { jsonCodec } from '../formats/index.ts';
import type { RecoveryStore, StoredWork } from './recovery-store.ts';

/** Long enough to combine quick edits, short enough to lose little. */
const DELAY = 1_000;

export interface RecoveryListener {
  /** `description` has changed. */
  onUpdate(): void;
  /** The latest work does not fit. Called once, until storing works again. */
  onFailure(hasOlderCopy: boolean): void;
}

/**
 * Protects unsaved work against a crash or a closed page. It is not saving: the entry disappears
 * when the document is saved or given up, and restored work still counts as unsaved.
 */
export class Recovery {
  readonly #store: RecoveryStore;
  readonly #session: DocumentSession;
  readonly #unsavedWork: () => DocumentSnapshot | undefined;
  readonly #listener: RecoveryListener;
  #timer: number | undefined;
  #storedAt: Date | undefined;
  /** The latest work could not be stored. An older copy may exist. */
  #hasFailed = false;

  /** `unsavedWork` returns what a crash would destroy now, or undefined when that is nothing. */
  constructor(
    store: RecoveryStore,
    session: DocumentSession,
    unsavedWork: () => DocumentSnapshot | undefined,
    listener: RecoveryListener,
  ) {
    this.#store = store;
    this.#session = session;
    this.#unsavedWork = unsavedWork;
    this.#listener = listener;
    session.subscribe(() => {
      if (session.hasUnsavedChanges) this.schedule();
      else this.update();
    });
    // Also happens when the page is closed. A page in the background may end without notice.
    document.addEventListener('visibilitychange', () => {
      if (this.#timer !== undefined) this.update();
    });
  }

  /** The state of the copy, for the user. */
  get description(): string {
    if (!this.#storedAt) return 'None';
    const stored = `Stored on this device at ${this.#storedAt.toLocaleTimeString()}`;
    return this.#hasFailed ? `${stored}, without the latest changes` : stored;
  }

  /** Call it when unsaved work has changed without an event of the session. */
  schedule(): void {
    this.#timer ??= setTimeout(() => this.update(), DELAY);
  }

  /** Brings the entry up to date at once. Call it after saving, which has no event. */
  update(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    const hadFailed = this.#hasFailed;
    this.#hasFailed = !this.#writeEntry();
    if (this.#hasFailed && !hadFailed) this.#listener.onFailure(this.#storedAt !== undefined);
    this.#listener.onUpdate();
  }

  /** Returns false when the work does not fit. */
  #writeEntry(): boolean {
    const document = this.#unsavedWork();
    if (!document) {
      this.#store.clear();
      this.#storedAt = undefined;
      return true;
    }
    const encoded = jsonCodec.encode(document);
    if (!encoded.ok || !this.#store.write(encoded.text)) return false;
    this.#storedAt = new Date();
    return true;
  }

  /** Offers the latest work that another page has left behind. */
  offer(ask: (title: string, storedAt: Date) => Promise<'restore' | 'discard' | 'cancel'>) {
    return this.#store.offerAbandoned(async ({ text, storedAt }: StoredWork) => {
      const decoded = jsonCodec.decode(text);
      if (!decoded.ok) return 'skip';
      const { document } = decoded;
      const answer = await ask(document.get(document.rootId)?.title ?? '', storedAt);
      if (answer === 'cancel') return 'keep';
      if (answer === 'restore') {
        this.#session.load(document.toData(), { unsaved: true });
        // The work must have its new entry before the old one is removed.
        this.update();
        if (this.#hasFailed) return 'keep';
      }
      return 'remove';
    });
  }
}
