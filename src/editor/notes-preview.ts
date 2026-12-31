import type { NodeId } from '../core/index.ts';
import type { DiagramHit } from '../renderer-svg/index.ts';

/** What the preview needs from the diagram. */
export interface NotesSource {
  hitTest(target: EventTarget | null): DiagramHit | undefined;
  notesOf(id: NodeId): string | undefined;
}

/** Long enough not to flicker while the pointer crosses the diagram. */
const OPEN_DELAY = 250;
/** Leaves time to move the pointer into the preview, for example to scroll it. */
const CLOSE_DELAY = 250;
const GAP = 6;
const MAX_LENGTH = 5_000;

/** Shows the notes of an idea while the pointer rests on its notes mark. Any key closes it. */
export class NotesPreview {
  readonly #host: HTMLElement;
  readonly #source: NotesSource;
  readonly #card = document.createElement('div');
  #timer: number | undefined;
  #shownId: NodeId | undefined;

  constructor(host: HTMLElement, svg: SVGSVGElement, source: NotesSource, signal: AbortSignal) {
    this.#host = host;
    this.#source = source;
    this.#card.className = 'bt-notes-preview';
    this.#card.setAttribute('role', 'tooltip');
    svg.addEventListener('pointerover', (event) => this.#onPointerOver(event), { signal });
    svg.addEventListener('pointerleave', () => this.#closeSoon(), { signal });
    svg.addEventListener('pointerdown', () => this.close(), { signal });
    this.#card.addEventListener('pointerenter', () => clearTimeout(this.#timer), { signal });
    this.#card.addEventListener('pointerleave', () => this.#closeSoon(), { signal });
    window.addEventListener('keydown', () => this.close(), { signal, capture: true });
    signal.addEventListener('abort', () => this.close());
  }

  close(): void {
    clearTimeout(this.#timer);
    this.#shownId = undefined;
    this.#card.remove();
  }

  #onPointerOver({ target, pointerType, buttons }: PointerEvent): void {
    const hit = this.#source.hitTest(target);
    // A touch is a tap, which opens the notes themselves.
    if (hit?.part !== 'notes' || pointerType === 'touch' || buttons !== 0) {
      this.#closeSoon();
      return;
    }
    clearTimeout(this.#timer);
    if (hit.nodeId === this.#shownId) return;
    const mark = target as Element;
    this.#timer = window.setTimeout(() => this.#open(hit.nodeId, mark), OPEN_DELAY);
  }

  #closeSoon(): void {
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => this.close(), CLOSE_DELAY);
  }

  #open(id: NodeId, mark: Element): void {
    const notes = this.#source.notesOf(id);
    // The idea may have been changed or removed since the pointer came.
    if (!notes || !mark.isConnected) return this.close();
    this.#shownId = id;
    this.#card.textContent = notes.length > MAX_LENGTH ? `${notes.slice(0, MAX_LENGTH)}…` : notes;
    this.#host.append(this.#card);
    this.#card.scrollTop = 0;
    this.#place(mark.getBoundingClientRect());
  }

  /** Below the mark, or above it when there is no room. */
  #place(mark: DOMRect): void {
    const host = this.#host.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = this.#card;
    const below = mark.bottom - host.top + GAP;
    const above = mark.top - host.top - GAP - height;
    const left = Math.min(mark.left - host.left, host.width - width - GAP);
    this.#card.style.left = `${Math.max(GAP, left)}px`;
    this.#card.style.top = `${below + height > host.height && above >= 0 ? above : below}px`;
  }
}
