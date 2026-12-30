/**
 * Delivers events to listeners in order. An event published by a listener is delivered after all
 * listeners have received the current one. An error in one listener does not affect the others.
 */
export class Publisher<E> {
  readonly #onListenerError: (error: unknown) => void;
  readonly #subscriptions = new Set<{ readonly listener: (event: E) => void }>();
  readonly #deliveries: (() => void)[] = [];
  #delivering = false;

  constructor(onListenerError: (error: unknown) => void) {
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
    try {
      for (let next = this.#deliveries.shift(); next; next = this.#deliveries.shift()) {
        try {
          next();
        } catch (error) {
          this.#onListenerError(error);
        }
      }
    } finally {
      this.#delivering = false;
    }
  }
}
