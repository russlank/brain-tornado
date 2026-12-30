import type { DocumentCommand, DocumentSession, NodeId, OperationError } from '../core/index.ts';
import type { Point, Size } from '../geometry/index.ts';
import {
  attachBranchDrag,
  attachKeyboard,
  attachViewInput,
  describeBinding,
  type KeyBinding,
} from '../interaction/index.ts';
import {
  exportSvg,
  SvgDiagram,
  TEXT_STYLE,
  type DiagramOptions,
  type DiagramSource,
  type SvgExport,
} from '../renderer-svg/index.ts';
import { fitCamera, panBy, revealRect, toScreen, ViewState, zoomAt } from '../view/index.ts';
import { createActions, type Action, type ActionContext, type ActionName } from './actions.ts';
import { BranchMove } from './branch-move.ts';
import { attachClipboard } from './clipboard.ts';
import { DEFAULT_KEYS } from './default-keys.ts';
import { FrameScheduler } from './frame-scheduler.ts';
import { TitleEditor, type TitleEdit } from './title-editor.ts';

export interface EditorOptions extends DiagramOptions {
  /** Replaces the default keys. */
  readonly keys?: readonly KeyBinding<ActionName>[];
  /** Receives edits that were refused, to tell the user why. */
  readonly onRejected?: (error: OperationError) => void;
}

const FIT_PADDING = 40;
const REVEAL_MARGIN = 24;

/**
 * Shows a session as a diagram inside an element, which must have a size of its own, and lets the
 * user edit it there. Several editors can share one session; each has its own selection, camera and
 * collapsed branches.
 */
export class Editor {
  readonly session: DocumentSession;
  /** Selection, camera and collapsed branches of this editor. */
  readonly view: ViewState;
  readonly #options: EditorOptions;
  readonly #root = document.createElement('div');
  readonly #diagram: SvgDiagram;
  readonly #titleEditor: TitleEditor;
  readonly #actions: Readonly<Record<ActionName, Action>>;
  readonly #keys: readonly KeyBinding<ActionName>[];
  readonly #frame = new FrameScheduler(() => this.#draw());
  readonly #disposal = new AbortController();
  /** Kept, because WebKit drops this object with its listeners when no script refers to it. */
  readonly #fonts = document.fonts;

  #layoutIsStale = true;
  #fitIsPending = true;
  /** Whether the active node must be brought into view after the next layout. */
  #revealIsPending = false;
  #size: Size;

  constructor(container: Element, session: DocumentSession, options: EditorOptions = {}) {
    this.session = session;
    this.view = new ViewState(session);
    this.#options = options;
    this.#keys = options.keys ?? DEFAULT_KEYS;
    Object.assign(this.#root.style, { position: 'relative', width: '100%', height: '100%' });
    this.#root.style.overflow = 'hidden';
    container.append(this.#root);
    this.#diagram = new SvgDiagram(this.#root, options);
    this.#size = this.#diagram.size;
    this.#titleEditor = new TitleEditor(
      this.#root,
      {
        size: TEXT_STYLE.fontSize,
        lineHeight: TEXT_STYLE.lineHeight,
        family: this.#diagram.fontFamily,
      },
      () => this.focus(),
    );

    const context: ActionContext = {
      session,
      view: this.view,
      execute: (command, label, restore) => this.#execute(command, label, restore),
      editTitle: (edit) => this.#editTitle(edit),
    };
    this.#actions = createActions(context);
    const cancelDrag = this.#attachInput(context);
    this.#followChanges(cancelDrag);
    this.#frame.request();
  }

  /** Runs an action and returns true, or returns false when it is not available. */
  run(name: ActionName): boolean {
    // A title that is refused stays open, and the action must not take its place.
    if (!this.#titleEditor.commit()) return false;
    const action = this.#actions[name];
    if (!action.isAvailable()) return false;
    action.run();
    this.#requestReveal();
    return true;
  }

  canRun(name: ActionName): boolean {
    return this.#actions[name].isAvailable();
  }

  /** Name and keys of an action for a button or menu, for example `Undo (Ctrl+Z)`. */
  describe(name: ActionName): string {
    const { label } = this.#actions[name];
    const binding = this.#keys.find(({ action }) => action === name);
    const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
    return binding ? `${label} (${describeBinding(binding, isMac)})` : label;
  }

  /**
   * Finishes a title that is being edited, for example before saving. Returns false when the title
   * was refused; it then stays open.
   */
  commitTitle(): boolean {
    if (this.#titleEditor.nodeId === undefined) return true;
    if (!this.#titleEditor.commit()) return false;
    this.focus();
    return true;
  }

  focus(): void {
    this.#diagram.svg.focus({ preventScroll: true });
  }

  /** Selects an idea and brings it into view. Expands the branches around it if necessary. */
  show(id: NodeId): void {
    if (!this.#titleEditor.commit()) return;
    this.view.select(id);
    this.#requestReveal();
  }

  /** Shows the whole diagram. */
  fitToView(): void {
    this.#fitIsPending = true;
    this.#frame.request();
  }

  /**
   * The diagram as an SVG file that needs neither this page nor any other resource. Ideas in
   * collapsed branches are left out unless requested.
   */
  exportSvg({ includeCollapsed = false } = {}): SvgExport {
    const { document } = this.session;
    const everything: DiagramSource = {
      document,
      isCollapsed: () => false,
      visibleChildrenOf: (id) => document.get(id)?.children ?? [],
    };
    return exportSvg(includeCollapsed ? everything : this.view, this.#diagram.fontFamily);
  }

  /** Zooms at the center of the view. */
  zoomBy(factor: number): void {
    this.#zoomAt({ x: this.#size.width / 2, y: this.#size.height / 2 }, factor);
  }

  /** Keeps a title that is being edited, then removes the diagram and all listeners. */
  dispose(): void {
    this.#titleEditor.commit();
    this.#titleEditor.close();
    this.#disposal.abort();
    this.#frame.cancel();
    this.view.dispose();
    this.#root.remove();
  }

  /** Returns a function that cancels a drag in progress. */
  #attachInput(context: ActionContext): () => void {
    const { signal } = this.#disposal;
    const { svg } = this.#diagram;
    attachViewInput(
      svg,
      this.#diagram,
      {
        panBy: (delta) => this.view.setCamera(panBy(this.view.camera, delta)),
        zoomAt: (point, factor) => this.#zoomAt(point, factor),
        select: (id) => this.view.select(id),
        toggleSelected: (id) => this.view.toggleSelected(id),
        rename: (id) => {
          this.view.select(id);
          this.run('rename');
        },
        toggle: (id) => this.view.setCollapsed(id, !this.view.isCollapsed(id)),
      },
      signal,
    );
    attachKeyboard(svg, this.#keys, (name) => this.run(name), signal);
    attachClipboard(svg, context, signal);
    const branchMove = new BranchMove(this.view, this.#diagram, (command) => {
      this.#execute(command, 'Move');
    });
    return attachBranchDrag(svg, this.#diagram, branchMove, signal);
  }

  #followChanges(cancelDrag: () => void): void {
    const { signal } = this.#disposal;
    const onAbort = (cleanUp: () => void) => signal.addEventListener('abort', cleanUp);
    onAbort(
      this.session.subscribe((event) => {
        // The places that a drag refers to may no longer exist.
        cancelDrag();
        if (event.type === 'load') {
          this.#titleEditor.close();
          this.#fitIsPending = true;
        }
        this.#requestLayout();
      }),
    );
    onAbort(
      this.view.subscribe((change) => {
        if (change === 'collapse') this.#requestLayout();
        else this.#frame.request();
      }),
    );
    const resizeObserver = new ResizeObserver(() => this.#followSize());
    resizeObserver.observe(this.#diagram.svg);
    onAbort(() => resizeObserver.disconnect());
    this.#followFonts();
  }

  /** Uses the end of loading from the promise, because WebKit does not send an event for it. */
  #followFonts(): void {
    const { signal } = this.#disposal;
    const measureWhenLoaded = () =>
      void this.#fonts.ready.then(() => {
        if (!signal.aborted) this.#measureAgain();
      });
    if (this.#fonts.status === 'loading') measureWhenLoaded();
    this.#fonts.addEventListener('loading', measureWhenLoaded, { signal });
  }

  #execute(command: DocumentCommand, label: string, restore?: () => void) {
    const result = this.session.execute(command, { label });
    if (result.ok) {
      this.#requestReveal();
      return result;
    }
    restore?.();
    this.#options.onRejected?.(result.error);
    return undefined;
  }

  #editTitle(edit: TitleEdit): void {
    this.#titleEditor.open(edit);
    // The next frame puts the field in its place, before the browser shows it.
    this.#requestReveal();
  }

  #zoomAt(point: Point, factor: number): void {
    this.view.setCamera(zoomAt(this.view.camera, point, factor));
  }

  #requestLayout(): void {
    this.#layoutIsStale = true;
    this.#frame.request();
  }

  /** Not for clicks: a moving diagram would make the second click of a double-click miss. */
  #requestReveal(): void {
    this.#revealIsPending = true;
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
    this.#adjustCamera();
    this.#diagram.setSelection(this.view.selectedIds);
    this.#diagram.setCamera(this.view.camera);
    this.#placeTitleEditor();
  }

  #adjustCamera(): void {
    // The page may have changed the size since the last notification.
    if (this.#fitIsPending) this.#size = this.#diagram.size;
    // A hidden editor has no size; it is fitted when it appears.
    if (this.#size.width === 0 || this.#size.height === 0) return;
    const activeBox = this.#boxOf(this.view.activeId);
    if (this.#fitIsPending) {
      this.view.setCamera(fitCamera(this.#diagram.bounds, this.#size, FIT_PADDING));
    } else if (this.#revealIsPending && activeBox) {
      this.view.setCamera(revealRect(this.view.camera, activeBox, this.#size, REVEAL_MARGIN));
    }
    this.#fitIsPending = false;
    this.#revealIsPending = false;
  }

  #placeTitleEditor(): void {
    const { nodeId } = this.#titleEditor;
    if (nodeId === undefined) return;
    const box = this.#boxOf(nodeId);
    // Another view may have deleted the node in the meantime.
    if (!box) return this.#titleEditor.close();
    const { camera } = this.view;
    const { x, y } = toScreen(camera, box);
    const { scale } = camera;
    const size = { width: box.width * scale, height: box.height * scale };
    this.#titleEditor.place({ x, y, ...size }, scale);
  }

  #boxOf(id: NodeId | undefined) {
    return id === undefined ? undefined : this.#diagram.layout?.boxes.get(id);
  }
}
