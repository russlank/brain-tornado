/**
 * Delivers events to listeners in order. An event published by a listener is delivered after all
 * listeners have received the current one. An error in one listener does not affect the others.
 */
export class Publisher<E> {
  readonly #onListenerError: (error: unknown) => void;
  readonly #subscriptions = new Set<{ readonly listener: (event: E) => void }>();
  readonly #deliveries: (() => void)[] = [];
  #delivering = false;

  /** Without `onListenerError`, errors become unhandled promise rejections. */
  constructor(onListenerError: (error: unknown) => void = rejectUnhandled) {
    this.#onListenerError = onListenerError;
  }

  /** Returns a function that ends the subscription. */
  subscribe(listener: (event: E) => void): () => void {
    const subscription = { listener };
    this.#subscriptions.add(subscription);
    return () => void this.#subscriptions.delete(subscription);
  }

  publish(event: E): void {
    // Only those subscribed at the time of the change receive it.
    for (const subscription of this.#subscriptions) {
      this.#deliveries.push(() => {
        if (this.#subscriptions.has(subscription)) subscription.listener(event);
      });
    }
    if (!this.#delivering) this.#deliver();
  }

  #deliver(): void {
    this.#delivering = true;
    for (let next = this.#deliveries.shift(); next; next = this.#deliveries.shift()) {
      try {
        next();
      } catch (error) {
        this.#report(error);
      }
    }
    this.#delivering = false;
  }

  /** Never throws, because the change is complete and the other listeners wait for it. */
  #report(error: unknown): void {
    try {
      this.#onListenerError(error);
    } catch (reportError) {
      const message = 'A listener has failed, and so has the report of it.';
      rejectUnhandled(new AggregateError([error, reportError], message));
    }
  }
}

/** Shows an error in the browser console, or stops a Node.js process, but not the caller. */
function rejectUnhandled(error: unknown): void {
  void Promise.reject(error as Error);
}
