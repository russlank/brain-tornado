import { createRandomId } from '../core/index.ts';

const KEY_PREFIX = 'brain-tornado.unsaved.';
/** WebKit sometimes releases the lock of a closed page only after the next page has started. */
const SECOND_LOOK_DELAY = 1_000;

export interface StoredWork {
  readonly text: string;
  readonly storedAt: Date;
}

/**
 * Keeps the unsaved work of each open page in the local storage of the browser, one entry per page.
 * A page holds a lock with the name of its entry. An entry without a lock was therefore left behind
 * by a page that has crashed or was closed.
 */
export class RecoveryStore {
  readonly #storage: Storage;
  readonly #ownKey = KEY_PREFIX + createRandomId();

  /** Undefined when the browser does not allow storage, or locks because the page is not secure. */
  static open(): RecoveryStore | undefined {
    try {
      return 'locks' in navigator ? new RecoveryStore(localStorage) : undefined;
    } catch {
      return undefined;
    }
  }

  private constructor(storage: Storage) {
    this.#storage = storage;
    // Never resolved: the browser releases the lock when the page is gone.
    void navigator.locks.request(this.#ownKey, () => new Promise<void>(() => undefined));
  }

  /**
   * Replaces the entry of this page. Returns false when there is not enough space; the previous entry
   * then stays, because older work is better than none.
   */
  write(text: string): boolean {
    try {
      this.#storage.setItem(this.#ownKey, JSON.stringify({ storedAt: Date.now(), text }));
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    this.#storage.removeItem(this.#ownKey);
  }

  /**
   * Hands over the latest entry that was left behind and lets the callback decide what happens to
   * it. After `skip` the next one follows. Other pages cannot take the same entry meanwhile. Looks
   * again after a moment when there was nothing at first.
   */
  async offerAbandoned(
    decide: (work: StoredWork) => Promise<'remove' | 'keep' | 'skip'>,
  ): Promise<void> {
    if (await this.#offerUnlocked(decide)) return;
    await new Promise((resolve) => setTimeout(resolve, SECOND_LOOK_DELAY));
    await this.#offerUnlocked(decide);
  }

  /** Returns false when every entry was skipped or belongs to an open page. */
  async #offerUnlocked(
    decide: (work: StoredWork) => Promise<'remove' | 'keep' | 'skip'>,
  ): Promise<boolean> {
    const entries = Object.keys(this.#storage)
      .filter((key) => key.startsWith(KEY_PREFIX) && key !== this.#ownKey)
      .flatMap((key) => {
        const work = parseEntry(this.#storage.getItem(key));
        return work ? [{ key, work }] : [];
      })
      .sort((a, b) => b.work.storedAt.getTime() - a.work.storedAt.getTime());
    for (const { key, work } of entries) {
      const decision = await navigator.locks.request(key, { ifAvailable: true }, async (lock) =>
        lock && this.#storage.getItem(key) !== null ? decide(work) : 'skip',
      );
      if (decision === 'remove') this.#storage.removeItem(key);
      if (decision !== 'skip') return true;
    }
    return false;
  }
}

function parseEntry(entry: string | null): StoredWork | undefined {
  try {
    const { storedAt, text } = JSON.parse(entry ?? '') as { storedAt?: unknown; text?: unknown };
    if (typeof storedAt !== 'number' || typeof text !== 'string') return undefined;
    return { text, storedAt: new Date(storedAt) };
  } catch {
    return undefined;
  }
}
