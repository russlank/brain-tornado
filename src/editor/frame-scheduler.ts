/** Combines all requests made before the next animation frame into one call. */
export class FrameScheduler {
  readonly #callback: () => void;
  #request: number | undefined;

  constructor(callback: () => void) {
    this.#callback = callback;
  }

  request(): void {
    this.#request ??= requestAnimationFrame(() => {
      this.#request = undefined;
      this.#callback();
    });
  }

  cancel(): void {
    if (this.#request !== undefined) cancelAnimationFrame(this.#request);
    this.#request = undefined;
  }
}
