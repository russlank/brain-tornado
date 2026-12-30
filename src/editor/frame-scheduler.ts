/** Far longer than a frame takes, but still short for somebody who waits for it. */
const LATEST = 100;

/** Combines all requests made before the next animation frame into one call. */
export class FrameScheduler {
  readonly #callback: () => void;
  #frame: number | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(callback: () => void) {
    this.#callback = callback;
  }

  request(): void {
    if (this.#frame !== undefined) return;
    this.#frame = requestAnimationFrame(() => this.#run());
    // WebKit sometimes delivers no frame until something else happens on the page.
    this.#timer = setTimeout(() => this.#run(), LATEST);
  }

  cancel(): void {
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
    clearTimeout(this.#timer);
    this.#frame = undefined;
  }

  #run(): void {
    this.cancel();
    this.#callback();
  }
}
