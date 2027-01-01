import type { DocumentSession, NodeId } from '../core/index.ts';
import type { SvgDiagram } from '../renderer-svg/index.ts';
import type { ViewState } from '../view/index.ts';

const HINT =
  'Click or tap the other idea, or go there and press Enter. Escape or the same action again cancels.';

/**
 * Adds a reference in two steps: `start` at one idea, then `choose` the other one. Meanwhile the
 * user can move around freely; any change of the document cancels it.
 */
export class NewReference {
  readonly #view: ViewState;
  readonly #diagram: SvgDiagram;
  readonly #connect: (fromId: NodeId, toId: NodeId) => void;
  readonly #hint = document.createElement('div');
  #fromId: NodeId | undefined;

  constructor(
    host: HTMLElement,
    session: DocumentSession,
    view: ViewState,
    diagram: SvgDiagram,
    connect: (fromId: NodeId, toId: NodeId) => void,
    signal: AbortSignal,
  ) {
    this.#view = view;
    this.#diagram = diagram;
    this.#connect = connect;
    this.#hint.className = 'bt-hint';
    this.#hint.setAttribute('role', 'status');
    host.append(this.#hint);
    diagram.svg.addEventListener('keydown', (event) => this.#onKeyDown(event), { signal });
    signal.addEventListener(
      'abort',
      session.subscribe(() => this.cancel()),
    );
  }

  get isStarted(): boolean {
    return this.#fromId !== undefined;
  }

  start(fromId: NodeId): void {
    this.#fromId = fromId;
    this.#hint.textContent = HINT;
    this.#diagram.svg.focus({ preventScroll: true });
    this.draw();
  }

  /** Returns false for the idea where it starts, which cannot be the other one too. */
  choose(toId: NodeId): boolean {
    const fromId = this.#fromId;
    if (fromId === undefined || toId === fromId) return false;
    this.cancel();
    this.#connect(fromId, toId);
    return true;
  }

  cancel(): void {
    if (!this.isStarted) return;
    this.#fromId = undefined;
    this.#hint.textContent = '';
    this.#diagram.showNewReference();
  }

  /** Follows the active idea. Call it after the diagram or the selection has changed. */
  draw(): void {
    if (this.#fromId === undefined) return;
    this.#diagram.showNewReference({ fromId: this.#fromId, toId: this.#view.activeId });
  }

  /** Receives the keys before the actions, in which they mean something else. */
  #onKeyDown(event: KeyboardEvent): void {
    if (!this.isStarted || event.isComposing) return;
    if (event.key === 'Escape') this.cancel();
    else if (event.key === 'Enter' && this.#view.activeId !== undefined) {
      this.choose(this.#view.activeId);
    } else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}
