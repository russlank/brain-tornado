import type { NodeChange } from '../commands/changes.ts';
import type { Limits } from '../limits.ts';

export interface HistoryEntry {
  readonly transactionId: number;
  readonly label: string | undefined;
  readonly changes: readonly NodeChange[];
  /** Identify the document content on each side, to recognize the saved content again. */
  readonly stateBefore: number;
  readonly stateAfter: number;
}

interface HistoryState {
  readonly done: HistoryEntry[];
  readonly undone: HistoryEntry[];
  readonly nodeChanges: number;
}

/** Undo and redo stacks. The oldest entries are dropped when a limit is exceeded. */
export class History {
  readonly #limits: Limits;
  #done: HistoryEntry[] = [];
  #undone: HistoryEntry[] = [];
  /** Changed nodes in `#done`. Undone entries were counted there before, so they stay bounded. */
  #nodeChanges = 0;
  /** What `add` replaced, until anything else happens. */
  #beforeAdd: HistoryState | undefined;

  constructor(limits: Limits) {
    this.#limits = limits;
  }

  get nextUndo(): HistoryEntry | undefined {
    return this.#done.at(-1);
  }

  get nextRedo(): HistoryEntry | undefined {
    return this.#undone.at(-1);
  }

  /** The last edit, unless something else has happened since. */
  get nextWithdrawal(): HistoryEntry | undefined {
    return this.#beforeAdd && this.nextUndo;
  }

  /** Records a new edit, which makes undone edits unreachable. */
  add(entry: HistoryEntry): void {
    this.#beforeAdd = { done: this.#done, undone: this.#undone, nodeChanges: this.#nodeChanges };
    this.#undone = [];
    this.#done = [...this.#done, entry];
    this.#nodeChanges += entry.changes.length;
    // The newest edit can always be undone, however large it is.
    while (
      this.#done.length > 1 &&
      (this.#done.length > this.#limits.historyEntries ||
        this.#nodeChanges > this.#limits.historyNodeChanges)
    ) {
      this.#nodeChanges -= this.#done.shift()?.changes.length ?? 0;
    }
  }

  /** Returns to the state before the last `add`. */
  markWithdrawn(): void {
    if (!this.#beforeAdd) return;
    const { done, undone, nodeChanges } = this.#beforeAdd;
    this.#done = done;
    this.#undone = undone;
    this.#nodeChanges = nodeChanges;
    this.#beforeAdd = undefined;
  }

  markUndone(): void {
    this.#beforeAdd = undefined;
    const entry = this.#done.pop();
    if (!entry) return;
    this.#nodeChanges -= entry.changes.length;
    this.#undone.push(entry);
  }

  markRedone(): void {
    this.#beforeAdd = undefined;
    const entry = this.#undone.pop();
    if (!entry) return;
    this.#nodeChanges += entry.changes.length;
    this.#done.push(entry);
  }

  clear(): void {
    this.#beforeAdd = undefined;
    this.#done = [];
    this.#undone = [];
    this.#nodeChanges = 0;
  }
}
