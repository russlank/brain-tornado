import type {
  DocumentCommand,
  DocumentItem,
  DocumentSession,
  NodeId,
  OperationError,
} from '../core/index.ts';
import { boundsOf, type Point, type Rect, type Size } from '../geometry/index.ts';
import {
  attachBranchDrag,
  attachKeyboard,
  attachMapInput,
  attachTouchInput,
  attachViewInput,
  describeBinding,
  type KeyBinding,
  type ViewActions,
} from '../interaction/index.ts';
import {
  exportSvg,
  OverviewMap,
  SvgDiagram,
  TEXT_STYLE,
  type DiagramOptions,
  type DiagramSource,
  type SvgExport,
} from '../renderer-svg/index.ts';
import {
  centerAt,
  fitCamera,
  fitsView,
  panBy,
  revealRect,
  toScreen,
  ViewState,
  zoomAt,
} from '../view/index.ts';
import { createActions, type Action, type ActionContext, type ActionName } from './actions.ts';
import { BranchMove } from './branch-move.ts';
import { attachClipboard } from './clipboard.ts';
import { DEFAULT_KEYS } from './default-keys.ts';
import { FrameScheduler } from './frame-scheduler.ts';
import { NewReference } from './new-reference.ts';
import { NotesPreview } from './notes-preview.ts';
import { TextEditor, type TextEdit } from './text-editor.ts';

export interface EditorOptions extends Omit<DiagramOptions, 'canChooseTags'> {
  /** Replaces the default keys. */
  readonly keys?: readonly KeyBinding<ActionName>[];
  /** Receives edits that were refused, to tell the user why. */
  readonly onRejected?: (error: OperationError) => void;
  /** Shows the notes of an idea, which the editor itself only previews. */
  readonly onShowNotes?: (id: NodeId) => void;
  /** Receives what the user should know about an action, such as that it has deleted hidden ideas. */
  readonly onMessage?: (message: string) => void;
  /**
   * Called with a tag, such as `#garden`, when the user clicks its label below a title. Without it, a
   * click there selects the idea.
   */
  readonly onChooseTag?: (tag: string) => void;
  /** Shows a small map in the corner while a part of the diagram is out of view. */
  readonly map?: boolean;
}

/** An action with all its keys, for a list of shortcuts. */
export interface Shortcut {
  readonly action: ActionName;
  readonly label: string;
  readonly keys: readonly string[];
}

/** Leaves room for what a host may show above the edge of the diagram, such as a search field. */
const REVEAL_MARGIN = 64;
/** Around the whole diagram; less where there is little room, as on a phone. */
const fitPadding = ({ width, height }: Size, isFiltered: boolean) =>
  Math.min(width, height) < 360 ? 16 : isFiltered && width > 600 ? REVEAL_MARGIN : 40;

/**
 * Shows a session as a diagram inside an element, which must have a size of its own, and lets the
 * user edit it there. Several editors can share one session; each has its own selection, camera and
 * collapsed branches, and its own filter.
 */
export class Editor {
  readonly session: DocumentSession;
  /** Selection, camera, collapsed branches and filter of this editor. */
  readonly view: ViewState;
  readonly #options: EditorOptions;
  readonly #root = document.createElement('div');
  readonly #diagram: SvgDiagram;
  readonly #textEditor: TextEditor;
  readonly #actions: Readonly<Record<ActionName, Action>>;
  readonly #keys: readonly KeyBinding<ActionName>[];
  readonly #frame = new FrameScheduler(() => this.#draw());
  readonly #newReference: NewReference;
  readonly #disposal = new AbortController();
  readonly #notesPreview: NotesPreview;
  #map: OverviewMap | undefined;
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
    this.#diagram = new SvgDiagram(this.#root, {
      ...options,
      canChooseTags: options.onChooseTag !== undefined,
    });
    this.#size = this.#diagram.size;
    this.#textEditor = new TextEditor(
      this.#root,
      {
        size: TEXT_STYLE.fontSize,
        lineHeight: TEXT_STYLE.lineHeight,
        family: this.#diagram.fontFamily,
      },
      () => this.focus(),
    );

    const connect = (fromId: NodeId, toId: NodeId) => this.#connect(fromId, toId);
    // Before the other input, because it uses some of the same keys.
    this.#newReference = new NewReference(
      this.#root,
      session,
      this.view,
      this.#diagram,
      connect,
      this.#disposal.signal,
    );
    const context: ActionContext = {
      session,
      view: this.view,
      execute: (command, label, restore) => this.#execute(command, label, restore),
      tell: (message) => options.onMessage?.(message),
      editText: (edit) => this.#editText(edit),
      zoomBy: (factor) => this.zoomBy(factor),
      fitToView: () => this.fitToView(),
      connect,
      newReference: this.#newReference,
      showNotes: options.onShowNotes,
    };
    this.#actions = createActions(context);
    const cancelDrag = this.#attachInput(context);
    this.#notesPreview = this.#attachNotesPreview();
    this.#followChanges(cancelDrag);
    this.setMapShown(options.map ?? false);
    this.#frame.request();
  }

  /** Runs an action and returns true, or returns false when it is not available. */
  run(name: ActionName): boolean {
    // A title that is refused stays open, and the action must not take its place.
    if (!this.#textEditor.commit()) return false;
    const action = this.#actions[name];
    if (!action.isAvailable()) return false;
    action.run();
    if (!action.placesView) this.#requestReveal();
    return true;
  }

  canRun(name: ActionName): boolean {
    return this.#actions[name].isAvailable();
  }

  /** Name and keys of an action for a button or menu, for example `Undo (Ctrl+Z)`. */
  describe(name: ActionName): string {
    const { label } = this.#actions[name];
    const [key] = this.#keysOf(name);
    return key === undefined ? label : `${label} (${key})`;
  }

  /** All actions that have keys, in the order of the actions. */
  get shortcuts(): readonly Shortcut[] {
    return (Object.keys(this.#actions) as ActionName[])
      .map((action) => ({
        action,
        label: this.#actions[action].label,
        keys: this.#keysOf(action),
      }))
      .filter(({ keys }) => keys.length > 0);
  }

  /** Whether the map may appear in the corner of the diagram. */
  get isMapShown(): boolean {
    return this.#map !== undefined;
  }

  setMapShown(shown: boolean): void {
    if (shown === this.isMapShown) return;
    if (!shown) {
      this.#map?.remove();
      this.#map = undefined;
      return;
    }
    const map = new OverviewMap(this.#root);
    this.#map = map;
    const goTo = (point: Point) =>
      this.view.setCamera(centerAt(this.view.camera, map.toWorld(point), this.#size));
    attachMapInput(map.element, goTo, this.#disposal.signal);
    // The next frame draws it, together with a layout that may be missing yet.
    this.#requestLayout();
  }

  /** Whether a title or label is being edited. A new idea is in the document before it has a title. */
  get isEditingText(): boolean {
    return this.#textEditor.owner !== undefined;
  }

  /**
   * Finishes a title or label that is being edited, for example before saving. Returns false when
   * the text was refused; it then stays open.
   */
  commitText(): boolean {
    if (!this.#textEditor.owner) return true;
    if (!this.#textEditor.commit()) return false;
    this.focus();
    return true;
  }

  focus(): void {
    this.#diagram.svg.focus({ preventScroll: true });
  }

  /**
   * Selects an idea or a reference and brings it into view. Expands the branches around it if
   * necessary.
   */
  show(item: DocumentItem): void {
    if (!this.#textEditor.commit()) return;
    if ('nodeId' in item) this.view.select(item.nodeId);
    else this.view.selectReference(item.fromId, item.toId);
    this.#requestReveal();
  }

  /** Shows the whole diagram. */
  fitToView(): void {
    this.#fitIsPending = true;
    this.#frame.request();
  }

  /**
   * The diagram as an SVG file that needs neither this page nor any other resource. Ideas in
   * collapsed branches, and those that the filter hides, are left out unless requested.
   */
  exportSvg({ includeHidden = false } = {}): SvgExport {
    const { document } = this.session;
    const everything: DiagramSource = {
      document,
      isCollapsed: () => false,
      visibleChildrenOf: (id) => document.get(id)?.children ?? [],
      isOnTheWay: () => false,
    };
    return exportSvg(includeHidden ? everything : this.view, this.#diagram.fontFamily);
  }

  /** Zooms at the center of the view. */
  zoomBy(factor: number): void {
    this.#zoomAt({ x: this.#size.width / 2, y: this.#size.height / 2 }, factor);
  }

  /**
   * Keeps a title that is being edited, then removes the diagram and all listeners. A title that is
   * refused is lost; call `commitText` first to find out.
   */
  dispose(): void {
    if (!this.#textEditor.commit()) this.#textEditor.cancel();
    this.#disposal.abort();
    this.#frame.cancel();
    this.view.dispose();
    this.#root.remove();
  }

  /** Returns a function that cancels a drag in progress. */
  #attachInput(context: ActionContext): () => void {
    const { signal } = this.#disposal;
    const { svg } = this.#diagram;
    const viewActions: ViewActions = {
      panBy: (delta) => this.view.setCamera(panBy(this.view.camera, delta)),
      zoomAt: (point, factor) => this.#zoomAt(point, factor),
      select: (id) => {
        if (this.#newReference.isStarted) this.#newReference.choose(id);
        else this.view.select(id);
      },
      toggleSelected: (id) => this.view.toggleSelected(id),
      selectReference: ({ fromId, toId }) => {
        this.#newReference.cancel();
        this.view.selectReference(fromId, toId);
      },
      editLabel: ({ fromId, toId }) => {
        this.view.selectReference(fromId, toId);
        this.run('rename');
      },
      rename: (id) => {
        this.view.select(id);
        this.run('rename');
      },
      toggle: (id) => this.view.setCollapsed(id, !this.view.isCollapsed(id)),
      openNotes: (id) => {
        this.view.select(id);
        this.run('show-notes');
      },
      chooseTag: (tag) => this.#options.onChooseTag?.(tag),
    };
    attachViewInput(svg, this.#diagram, viewActions, signal);
    attachKeyboard(svg, this.#keys, (name) => this.run(name), signal);
    attachClipboard(svg, context, signal);
    const branchMove = new BranchMove(
      this.view,
      this.#diagram,
      () => this.#newReference.cancel(),
      (command) => this.#execute(command, 'Move'),
    );
    const cancelDrag = attachBranchDrag(svg, this.#diagram, branchMove, signal);
    const cancelTouch = attachTouchInput(svg, this.#diagram, viewActions, branchMove, signal);
    return () => {
      cancelDrag();
      cancelTouch();
    };
  }

  #attachNotesPreview(): NotesPreview {
    const source = {
      hitTest: (target: EventTarget | null) => this.#diagram.hitTest(target),
      notesOf: (id: NodeId) => this.session.document.get(id)?.notes,
    };
    return new NotesPreview(this.#root, this.#diagram.svg, source, this.#disposal.signal);
  }

  #keysOf(name: ActionName): string[] {
    const keys = this.#keys
      .filter(({ action }) => action === name)
      .map((binding) => describeBinding(binding));
    return [...new Set(keys)];
  }

  #followChanges(cancelDrag: () => void): void {
    const { signal } = this.#disposal;
    const onAbort = (cleanUp: () => void) => signal.addEventListener('abort', cleanUp);
    onAbort(
      this.session.subscribe((event) => {
        // The places that a drag refers to may no longer exist.
        cancelDrag();
        this.#notesPreview.close();
        if (event.type === 'load') {
          this.#textEditor.close();
          this.#fitIsPending = true;
        }
        this.#requestLayout();
      }),
    );
    onAbort(
      this.view.subscribe((change) => {
        if (change !== 'selection') this.#notesPreview.close();
        if (change === 'collapse' || change === 'filter') this.#requestLayout();
        else this.#frame.request();
        if (change !== 'filter') return;
        // What is left may be far away from what was in view.
        if (this.view.isFiltered) this.fitToView();
        else this.#requestReveal();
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

  /** Adds a reference with one arrow, unless there is one already, and selects it. */
  #connect(fromId: NodeId, toId: NodeId): void {
    if (!this.session.document.referenceBetween(fromId, toId)) {
      this.#execute({ type: 'set-reference', fromId, toId, arrows: 'end' }, 'Add reference');
    }
    this.view.selectReference(fromId, toId);
  }

  #editText(edit: TextEdit): void {
    this.#textEditor.open(edit);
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
    // A keyboard on the screen takes room from the diagram just when a title is edited.
    if (this.#textEditor.owner) this.#revealIsPending = true;
    this.#frame.request();
  }

  /** Brings the diagram up to date. Runs at most once per animation frame. */
  #draw(): void {
    if (this.#layoutIsStale) {
      this.#layoutIsStale = false;
      this.#diagram.render(this.view);
      if (this.#diagram.scene) this.#map?.setScene(this.#diagram.scene);
    }
    this.#adjustCamera();
    this.#diagram.setSelection(this.view.selectedIds, this.view.selectedReference);
    this.#newReference.draw();
    this.#diagram.setCamera(this.view.camera);
    this.#map?.update(this.view.camera, this.#size);
    this.#placeTextEditor();
  }

  #adjustCamera(): void {
    // The page may have changed the size since the last notification.
    if (this.#fitIsPending) this.#size = this.#diagram.size;
    // A hidden editor has no size; it is fitted when it appears.
    if (this.#size.width === 0 || this.#size.height === 0) return;
    if (this.#fitIsPending) {
      const padding = fitPadding(this.#size, this.view.isFiltered);
      this.view.setCamera(fitCamera(this.#diagram.bounds, this.#size, padding));
    } else if (this.#revealIsPending) {
      const box = this.#selectedBox;
      if (box) this.view.setCamera(revealRect(this.view.camera, box, this.#size, REVEAL_MARGIN));
    }
    this.#fitIsPending = false;
    this.#revealIsPending = false;
  }

  #placeTextEditor(): void {
    const { owner } = this.#textEditor;
    if (!owner) return;
    const box = this.#textBoxOf(owner);
    // Another view may have deleted the owner in the meantime.
    if (!box) return this.#textEditor.close();
    const { camera } = this.view;
    const { x, y } = toScreen(camera, box);
    const { scale } = camera;
    const size = { width: box.width * scale, height: box.height * scale };
    this.#textEditor.place({ x, y, ...size }, scale);
  }

  #textBoxOf(owner: DocumentItem): Rect | undefined {
    if ('nodeId' in owner) {
      const node = this.session.document.get(owner.nodeId);
      return node && this.#diagram.titleBoxOf(node);
    }
    const reference = this.session.document.referenceBetween(owner.fromId, owner.toId);
    return reference && this.#diagram.labelBoxOf(reference);
  }

  /**
   * What to bring into view: the active node, or a whole reference. If that does not fit, its label,
   * or without one the idea that it leads to.
   */
  get #selectedBox(): Rect | undefined {
    const { activeId, camera, selectedReference } = this.view;
    if (!selectedReference) return this.#boxOf(activeId);
    const to = this.#boxOf(selectedReference.toId);
    const from = this.#boxOf(selectedReference.fromId);
    if (!from || !to) return undefined;
    const label = selectedReference.label && this.#diagram.labelBoxOf(selectedReference);
    const whole = boundsOf(label ? [from, to, label] : [from, to]);
    return fitsView(camera, whole, this.#size, REVEAL_MARGIN) ? whole : label || to;
  }

  #boxOf(id: NodeId | undefined) {
    return id === undefined ? undefined : this.#diagram.layout?.boxes.get(id);
  }
}
