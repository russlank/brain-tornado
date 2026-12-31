import type { DocumentFiles } from './document-files.ts';
import { canLinkFiles } from './linked-file.ts';

export interface AutoSaveElements {
  readonly menu: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly interval: HTMLSelectElement;
  readonly explanation: HTMLElement;
}

/**
 * Saves again and again in an interval that the user chooses. It never asks anything, so it only
 * writes into a file into which the user has saved before.
 */
export class AutoSave {
  readonly #elements: AutoSaveElements;
  readonly #files: DocumentFiles;
  #seconds = 0;
  #timer: number | undefined;

  constructor(
    elements: AutoSaveElements,
    files: DocumentFiles,
    seconds: number,
    onChange: (seconds: number) => void,
  ) {
    const { menu, interval } = elements;
    this.#elements = elements;
    this.#files = files;
    interval.disabled = !canLinkFiles();
    interval.addEventListener('change', () => {
      this.#start(Number(interval.value));
      onChange(this.#seconds);
    });
    menu.addEventListener('beforetoggle', () => this.#show());
    this.#start(canLinkFiles() ? seconds : 0);
  }

  /** It is switched on, but the user has to save once. */
  get isWaiting(): boolean {
    return this.#seconds > 0 && !this.#files.canSaveUnasked;
  }

  /** For the document details. */
  get description(): string {
    if (this.#seconds === 0) return 'Off';
    const interval = `Every ${describeInterval(this.#seconds)}`;
    return this.isWaiting ? `${interval}, after you have saved once` : interval;
  }

  #start(seconds: number): void {
    clearInterval(this.#timer);
    this.#seconds = seconds;
    if (seconds > 0) {
      this.#timer = setInterval(() => void this.#files.saveUnasked(), seconds * 1_000);
    }
    this.#show();
  }

  #show(): void {
    const { toggle, interval, explanation } = this.#elements;
    interval.value = String(this.#seconds);
    toggle.setAttribute('aria-pressed', String(this.#seconds > 0));
    explanation.textContent = this.#explain();
  }

  #explain(): string {
    if (!canLinkFiles()) {
      return 'Not possible here: this browser cannot write into files, or the page has no HTTPS.';
    }
    if (this.#seconds === 0) return 'Your work is saved only when you save it.';
    if (this.isWaiting) return 'Starts when you have saved this document once.';
    return `Saves into ${this.#files.description}.`;
  }
}

function describeInterval(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`;
  return seconds === 60 ? 'minute' : `${seconds / 60} minutes`;
}
