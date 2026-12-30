import type { DocumentSession } from '../core/index.ts';
import { jsonCodec } from '../formats/index.ts';
import type { RecoveryStore, StoredWork } from './recovery-store.ts';

/** Long enough to combine quick edits, short enough to lose little. */
const DELAY = 1_000;

export interface RecoveryListener {
  /** The stored copy was replaced or removed. */
  onUpdate(): void;
  /** Work cannot be protected. Called once. */
  onFailure(): void;
}

/**
 * Protects unsaved work against a crash or a closed page. It is not saving: the entry disappears
 * when the document is saved or given up, and restored work still counts as unsaved.
 */
export class Recovery {
  readonly #store: RecoveryStore;
  readonly #session: DocumentSession;
  readonly #listener: RecoveryListener;
  #timer: number | undefined;
  #hasFailed = false;
  #storedAt: Date | undefined;

  constructor(store: RecoveryStore, session: DocumentSession, listener: RecoveryListener) {
    this.#store = store;
    this.#session = session;
    this.#listener = listener;
    session.subscribe(() => {
      if (session.hasUnsavedChanges) this.#timer ??= setTimeout(() => this.update(), DELAY);
      else this.update();
    });
    // Also happens when the page is closed. A page in the background may end without notice.
    document.addEventListener('visibilitychange', () => {
      if (this.#timer !== undefined) this.update();
    });
  }

  /** When the current unsaved work was stored; undefined when there is no copy of it. */
  get storedAt(): Date | undefined {
    return this.#storedAt;
  }

  /** Brings the entry in line with the session. Call it after saving, which has no event. */
  update(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#storedAt = undefined;
    if (!this.#session.hasUnsavedChanges) {
      this.#store.clear();
      this.#listener.onUpdate();
      return;
    }
    const encoded = jsonCodec.encode(this.#session.document);
    if (encoded.ok && this.#store.write(encoded.text)) {
      this.#storedAt = new Date();
      this.#listener.onUpdate();
      return;
    }
    if (this.#hasFailed) return;
    this.#hasFailed = true;
    this.#listener.onFailure();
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
