import type { DocumentSession } from '../core/index.ts';
import { jsonCodec } from '../formats/index.ts';
import type { RecoveryStore, StoredWork } from './recovery-store.ts';

/** Long enough to combine quick edits, short enough to lose little. */
const DELAY = 1_000;

/**
 * Protects unsaved work against a crash or a closed page. It is not saving: the entry disappears
 * when the document is saved or given up, and restored work still counts as unsaved.
 */
export class Recovery {
  readonly #store: RecoveryStore;
  readonly #session: DocumentSession;
  /** Called once when work cannot be protected. */
  readonly #onFailure: () => void;
  #timer: number | undefined;
  #hasFailed = false;

  constructor(store: RecoveryStore, session: DocumentSession, onFailure: () => void) {
    this.#store = store;
    this.#session = session;
    this.#onFailure = onFailure;
    session.subscribe(() => {
      if (session.hasUnsavedChanges) this.#timer ??= setTimeout(() => this.update(), DELAY);
      else this.update();
    });
    // The last chance: the browser may end a page in the background without notice.
    document.addEventListener('visibilitychange', () => this.#flush());
    window.addEventListener('pagehide', () => this.#flush());
  }

  /** Brings the entry in line with the session. Call it after saving, which has no event. */
  update(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (!this.#session.hasUnsavedChanges) {
      this.#store.clear();
      return;
    }
    const encoded = jsonCodec.encode(this.#session.document);
    if ((encoded.ok && this.#store.write(encoded.text)) || this.#hasFailed) return;
    this.#hasFailed = true;
    this.#onFailure();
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

  #flush(): void {
    if (this.#timer !== undefined) this.update();
  }
}
