import type { DocumentSession } from '../core/index.ts';
import type { Point, Size } from '../geometry/index.ts';
import { attachViewInput } from '../interaction/index.ts';
import { SvgDiagram, type DiagramOptions } from '../renderer-svg/index.ts';
import { fitCamera, panBy, ViewState, zoomAt } from '../view/index.ts';
import { FrameScheduler } from './frame-scheduler.ts';

export type EditorOptions = DiagramOptions;

const FIT_PADDING = 40;

/**
 * Shows a session as a diagram inside an element, which must have a size of its own. Several
 * editors can share one session; each has its own selection, camera and collapsed branches.
 */
export class Editor {
  readonly session: DocumentSession;
  /** Selection, camera and collapsed branches of this editor. */
  readonly view: ViewState;
  readonly #diagram: SvgDiagram;
  readonly #frame = new FrameScheduler(() => this.#draw());
  readonly #disposal = new AbortController();

  #layoutIsStale = true;
  #fitIsPending = true;
  #size: Size;

  constructor(container: Element, session: DocumentSession, options: EditorOptions = {}) {
    this.session = session;
    this.view = new ViewState(session);
    this.#diagram = new SvgDiagram(container, options);
    this.#size = this.#diagram.size;
    const { signal } = this.#disposal;
    const onAbort = (cleanUp: () => void) => signal.addEventListener('abort', cleanUp);

    onAbort(
      session.subscribe((event) => {
        if (event.type === 'load') this.#fitIsPending = true;
        this.#requestLayout();
      }),
    );
    onAbort(
      this.view.subscribe((change) => {
        if (change === 'collapse') this.#requestLayout();
        else this.#frame.request();
      }),
    );
    attachViewInput(
      this.#diagram.svg,
      this.#diagram,
      {
        panBy: (delta) => this.view.setCamera(panBy(this.view.camera, delta)),
        zoomAt: (point, factor) => this.#zoomAt(point, factor),
        select: (id) => this.view.select(id),
        toggle: (id) => this.view.setCollapsed(id, !this.view.isCollapsed(id)),
      },
      signal,
    );
    const resizeObserver = new ResizeObserver(() => this.#followSize());
    resizeObserver.observe(this.#diagram.svg);
    onAbort(() => resizeObserver.disconnect());
    document.fonts.addEventListener('loadingdone', () => this.#measureAgain(), { signal });

    this.#frame.request();
  }

  /** Shows the whole diagram. */
  fitToView(): void {
    this.#fitIsPending = true;
    this.#frame.request();
  }

  /** Zooms at the center of the view. */
  zoomBy(factor: number): void {
    this.#zoomAt({ x: this.#size.width / 2, y: this.#size.height / 2 }, factor);
  }

  /** Removes the diagram and all listeners. The session stays usable. */
  dispose(): void {
    this.#disposal.abort();
    this.#frame.cancel();
    this.view.dispose();
    this.#diagram.dispose();
  }

  #zoomAt(point: Point, factor: number): void {
    this.view.setCamera(zoomAt(this.view.camera, point, factor));
  }

  #requestLayout(): void {
    this.#layoutIsStale = true;
    this.#frame.request();
  }

  #measureAgain(): void {
    this.#diagram.forgetMeasurements();
    this.#requestLayout();
  }

  /** Keeps the center of the view in the center when the size changes. */
  #followSize(): void {
    const previous = this.#size;
    this.#size = this.#diagram.size;
    if (previous.width > 0 && this.#size.width > 0) {
      const delta = {
        x: (this.#size.width - previous.width) / 2,
        y: (this.#size.height - previous.height) / 2,
      };
      if (delta.x !== 0 || delta.y !== 0) this.view.setCamera(panBy(this.view.camera, delta));
    }
    this.#frame.request();
  }

  /** Brings the diagram up to date. Runs at most once per animation frame. */
  #draw(): void {
    if (this.#layoutIsStale) {
      this.#layoutIsStale = false;
      this.#diagram.render(this.view);
    }
    // A hidden editor has no size; it is fitted when it appears.
    if (this.#fitIsPending && this.#size.width > 0 && this.#size.height > 0) {
      this.#fitIsPending = false;
      this.view.setCamera(fitCamera(this.#diagram.bounds, this.#size, FIT_PADDING));
    }
    this.#diagram.setSelected(this.view.selectedId);
    this.#diagram.setCamera(this.view.camera);
  }
}
