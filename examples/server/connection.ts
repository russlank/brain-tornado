import { createRandomId, type DocumentSession, type NodeChange } from 'brain-tornado';
import type { ChangesMessage, EditRequest } from './api.ts';
import type { StoredDocument } from './shared-document.ts';

/** Marks changes that came from the server, which must not go back there. */
const FROM_SERVER = 'server';
const RETRY_DELAY = 1_000;

export interface ConnectionState {
  readonly isConnected: boolean;
  /** Edits that the server has not confirmed yet. */
  readonly waiting: number;
}

export interface ConnectionListener {
  onState(state: ConnectionState): void;
  /** Edits of this page did not fit any more, because others have changed the same ideas. */
  onLostEdits(count: number): void;
}

/**
 * Keeps a session equal to the document on the server. The session never waits: edits apply at once
 * and are sent afterwards, one by one. Whenever both may differ, the document is fetched again and
 * the edits that still wait are repeated on it.
 */
export class Connection {
  readonly #session: DocumentSession;
  readonly #address: string;
  readonly #listener: ConnectionListener;
  #source: EventSource | undefined;
  /** New with each document from the server. Undefined while there is no connection. */
  #origin: string | undefined;
  #waiting: (readonly NodeChange[])[] = [];
  #isSending = false;
  #lostEdits = 0;

  constructor(session: DocumentSession, address: string, listener: ConnectionListener) {
    this.#session = session;
    this.#address = address;
    this.#listener = listener;
    session.subscribe((event) => {
      if (event.type === 'load' || event.origin === FROM_SERVER) return;
      this.#waiting.push(event.changes);
      this.#report();
      void this.#send();
    });
    this.#connect();
  }

  #connect(): void {
    const source = new EventSource(`${this.#address}/events`);
    this.#source = source;
    source.addEventListener('document', ({ data }: MessageEvent<string>) => {
      this.#takeOver(JSON.parse(data) as StoredDocument);
    });
    source.addEventListener('changes', ({ data }: MessageEvent<string>) => {
      this.#receive(JSON.parse(data) as ChangesMessage);
    });
    source.addEventListener('error', () => this.#reconnect(RETRY_DELAY));
  }

  /** Browsers would try again by themselves, but not after every kind of error. */
  #reconnect(delay = 0): void {
    if (!this.#source) return;
    this.#source.close();
    this.#source = undefined;
    this.#origin = undefined;
    this.#report();
    setTimeout(() => this.#connect(), delay);
  }

  #takeOver({ document }: StoredDocument): void {
    this.#origin = createRandomId();
    const waiting = this.#waiting;
    this.#waiting = [];
    const loaded = this.#session.load(document, { origin: FROM_SERVER });
    if (!loaded.ok) throw new Error(loaded.error.message);
    for (const changes of waiting) {
      // The listener above lets them wait again.
      if (!this.#session.execute({ type: 'apply-changes', changes }).ok) this.#lostEdits += 1;
    }
    if (this.#lostEdits > 0) this.#listener.onLostEdits(this.#lostEdits);
    this.#lostEdits = 0;
    this.#report();
    void this.#send();
  }

  #receive({ origin, changes }: ChangesMessage): void {
    if (origin === this.#origin) return;
    const command = { type: 'apply-changes', changes } as const;
    // It does not fit when this page has just changed the same idea.
    if (!this.#session.execute(command, { origin: FROM_SERVER }).ok) this.#reconnect();
  }

  async #send(): Promise<void> {
    if (this.#isSending) return;
    this.#isSending = true;
    for (let changes = this.#waiting[0]; changes && this.#origin; changes = this.#waiting[0]) {
      const origin = this.#origin;
      const status = await this.#post({ command: { type: 'apply-changes', changes }, origin });
      // Meanwhile the document has come again, and with it a new list.
      if (origin !== this.#origin) continue;
      const isRefused = status === 409 || status === 422;
      if (status === 200 || isRefused) this.#waiting.shift();
      if (isRefused) this.#lostEdits += 1;
      if (status !== 200) this.#reconnect(isRefused ? 0 : RETRY_DELAY);
      this.#report();
    }
    this.#isSending = false;
  }

  /** The status of the answer, or 0 without one. */
  async #post(body: EditRequest): Promise<number> {
    try {
      const { status } = await fetch(`${this.#address}/commands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return status;
    } catch {
      return 0;
    }
  }

  #report(): void {
    this.#listener.onState({
      isConnected: this.#origin !== undefined,
      waiting: this.#waiting.length,
    });
  }
}
