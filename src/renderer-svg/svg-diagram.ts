import type { DocumentSnapshot, NodeId } from '../core/index.ts';
import type { Point, Rect, Size } from '../geometry/index.ts';
import { layoutTree, type DropPlace, type Edge, type TreeLayout } from '../layout/index.ts';
import type { Camera } from '../view/index.ts';
import { drawDropPreview } from './drop-preview.ts';
import { NodeElement } from './node-element.ts';
import { BRANCH_COLORS, DEFAULT_FONT_FAMILY, DIAGRAM_CSS, TEXT_STYLE } from './style.ts';
import { arrangeChildren, createSvg, setAttributes } from './svg.ts';
import { createCanvasMeasure, TitleSizer } from './title-sizer.ts';

/** What the diagram needs to know about the view it shows. */
export interface DiagramSource {
  readonly document: DocumentSnapshot;
  isCollapsed(id: NodeId): boolean;
  visibleChildrenOf(id: NodeId): readonly NodeId[];
}

export interface DiagramOptions {
  readonly label?: string;
  /** CSS font family for titles. */
  readonly fontFamily?: string;
}

/** What is at a place in the diagram. */
export interface DiagramHit {
  readonly nodeId: NodeId;
  readonly part: 'node' | 'toggle';
}

/** A drag in progress, as the diagram shows it. */
export interface DragPreview {
  readonly draggedIds: readonly NodeId[];
  readonly place: DropPlace | undefined;
  /** The node that would become the parent; undefined when the drop is not allowed. */
  readonly parentId: NodeId | undefined;
}

let diagramCount = 0;

/**
 * Draws one view as SVG inside a container. It keeps only derived data, all of which is rebuilt
 * from the document, and it never changes the document or the view.
 */
export class SvgDiagram {
  readonly svg: SVGSVGElement;
  readonly fontFamily: string;
  readonly #viewport = createSvg('g', { class: 'bt-viewport', role: 'none' });
  readonly #edgesLayer = createSvg('g', { class: 'bt-edges', 'aria-hidden': 'true' });
  readonly #nodesLayer = createSvg('g', { class: 'bt-nodes', role: 'none' });
  readonly #dropLayer = createSvg('g', { class: 'bt-drop', 'aria-hidden': 'true' });
  readonly #sizer: TitleSizer;
  readonly #nodes = new Map<NodeId, NodeElement>();
  readonly #edges = new Map<NodeId, SVGPathElement>();
  readonly #idPrefix = `bt-${++diagramCount}-`;
  #elementCount = 0;
  #selectedIds: readonly NodeId[] = [];
  #draggedIds: readonly NodeId[] = [];
  #layout: TreeLayout | undefined;

  constructor(container: Element, options: DiagramOptions = {}) {
    this.fontFamily = options.fontFamily ?? DEFAULT_FONT_FAMILY;
    this.#sizer = new TitleSizer(createCanvasMeasure(this.fontFamily));
    this.svg = createSvg('svg', {
      class: 'bt-diagram',
      role: 'tree',
      tabindex: 0,
      'aria-multiselectable': 'true',
      'aria-label': options.label ?? 'Idea diagram',
    });
    this.svg.style.font = `${TEXT_STYLE.fontSize}px ${this.fontFamily}`;
    const style = createSvg('style');
    style.textContent = DIAGRAM_CSS;
    this.#viewport.append(this.#edgesLayer, this.#nodesLayer, this.#dropLayer);
    this.svg.append(style, this.#viewport);
    container.append(this.svg);
  }

  /** Bounds of all visible nodes in world coordinates. */
  get bounds(): Rect {
    return this.#layout?.bounds ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  get size(): Size {
    const { width, height } = this.svg.getBoundingClientRect();
    return { width, height };
  }

  /** The current layout; undefined before the first `render`. */
  get layout(): TreeLayout | undefined {
    return this.#layout;
  }

  /** Measures again on the next `render`, for use after a font has loaded. */
  forgetMeasurements(): void {
    this.#sizer.clear();
  }

  /** Lays out the visible tree and updates the elements that differ. */
  render(source: DiagramSource): void {
    const { document } = source;
    this.#sizer.startPass();
    const titleOf = (id: NodeId) => document.get(id)?.title ?? '';
    const layout = layoutTree({
      rootId: document.rootId,
      childrenOf: (id) => source.visibleChildrenOf(id),
      sizeOf: (id) => this.#sizer.measure(titleOf(id)).size,
    });
    this.#layout = layout;

    const places = placesOf(document.rootId, layout.edges);
    this.#updateNodes(source, layout, places);
    this.#updateEdges(layout, places);
    this.setSelection(this.#selectedIds);
  }

  setCamera({ x, y, scale }: Camera): void {
    setAttributes(this.#viewport, { transform: `translate(${x} ${y}) scale(${scale})` });
  }

  /** Marks the selected nodes. The last one is the active node. */
  setSelection(ids: readonly NodeId[]): void {
    const activeId = ids.at(-1);
    for (const id of this.#selectedIds) this.#nodes.get(id)?.setSelected(false, false);
    for (const id of ids) this.#nodes.get(id)?.setSelected(true, id === activeId);
    this.#selectedIds = ids;
    const active = activeId === undefined ? undefined : this.#nodes.get(activeId);
    // Focus stays on the SVG, so redrawing nodes can never lose it.
    if (active) setAttributes(this.svg, { 'aria-activedescendant': active.group.id });
    else this.svg.removeAttribute('aria-activedescendant');
  }

  /** Shows a drag, or removes its traces when called without one. */
  showDrag(preview?: DragPreview): void {
    for (const id of this.#draggedIds) this.#nodes.get(id)?.setDragged(false);
    this.#draggedIds = preview?.draggedIds ?? [];
    for (const id of this.#draggedIds) this.#nodes.get(id)?.setDragged(true);

    const { place, parentId } = preview ?? {};
    const target = place && this.#layout?.boxes.get(place.targetId);
    const parent = parentId === undefined ? undefined : this.#layout?.boxes.get(parentId);
    this.#dropLayer.replaceChildren(
      ...(place && target ? drawDropPreview(place.position, target, parent) : []),
    );
    this.svg.classList.toggle('bt-dragging', preview !== undefined);
    this.svg.classList.toggle('bt-drop-invalid', target !== undefined && parent === undefined);
  }

  hitTest(target: EventTarget | null): DiagramHit | undefined {
    if (!(target instanceof Element) || !this.svg.contains(target)) return undefined;
    const nodeId = target.closest('[data-node-id]')?.getAttribute('data-node-id');
    if (nodeId === null || nodeId === undefined) return undefined;
    return { nodeId, part: target.closest('.bt-toggle') ? 'toggle' : 'node' };
  }

  #updateNodes(source: DiagramSource, layout: TreeLayout, places: Map<NodeId, Place>): void {
    const { document } = source;
    removeMissing(this.#nodes, layout.boxes, ({ group }) => group);
    for (const [id, box] of layout.boxes) {
      let element = this.#nodes.get(id);
      if (!element) {
        element = new NodeElement(id, `${this.#idPrefix}${++this.#elementCount}`);
        this.#nodes.set(id, element);
      }
      const node = document.get(id);
      const title = node?.title ?? '';
      const collapsed = source.isCollapsed(id);
      element.update({
        ...(places.get(id) as Place),
        box,
        title,
        hasNotes: Boolean(node?.notes),
        sizedTitle: this.#sizer.measure(title),
        collapsed: node?.children.length ? collapsed : undefined,
        hiddenCount: collapsed ? document.descendantsOf(id).length : 0,
      });
    }
    const inOrder = [...layout.boxes.keys()].map((id) => this.#nodes.get(id) as NodeElement);
    arrangeChildren(
      this.#nodesLayer,
      inOrder.map(({ group }) => group),
    );
  }

  #updateEdges(layout: TreeLayout, places: Map<NodeId, Place>): void {
    // An edge is identified by its child, because every child has exactly one.
    removeMissing(this.#edges, places, (path) => path);
    for (const { childId, start, end } of layout.edges) {
      let path = this.#edges.get(childId);
      if (!path) {
        path = createSvg('path', { 'data-edge-to': childId });
        this.#edges.set(childId, path);
        this.#edgesLayer.append(path);
      }
      const branchClass = places.get(childId)?.branchClass ?? '';
      setAttributes(path, { class: `bt-edge ${branchClass}`, d: curve(start, end) });
    }
  }
}

interface Place {
  readonly level: number;
  readonly position: number;
  readonly siblingCount: number;
  readonly branchClass: string | undefined;
}

/** Position of every node in the hierarchy. Each main branch passes its color on. */
function placesOf(rootId: NodeId, edges: readonly Edge[]): Map<NodeId, Place> {
  const siblingCounts = new Map<NodeId, number>();
  for (const { parentId } of edges) {
    siblingCounts.set(parentId, (siblingCounts.get(parentId) ?? 0) + 1);
  }
  const places = new Map<NodeId, Place>([
    [rootId, { level: 1, position: 1, siblingCount: 1, branchClass: undefined }],
  ]);
  const placed = new Map<NodeId, number>();
  // Edges are listed from the root outwards, so a parent's place is always known.
  for (const { parentId, childId } of edges) {
    const parent = places.get(parentId) as Place;
    const position = (placed.get(parentId) ?? 0) + 1;
    placed.set(parentId, position);
    places.set(childId, {
      level: parent.level + 1,
      position,
      siblingCount: siblingCounts.get(parentId) as number,
      branchClass: parent.branchClass ?? `bt-branch-${(position - 1) % BRANCH_COLORS}`,
    });
  }
  return places;
}

function removeMissing<T>(
  elements: Map<NodeId, T>,
  current: ReadonlyMap<NodeId, unknown>,
  elementOf: (value: T) => Element,
): void {
  for (const [id, value] of elements) {
    if (current.has(id)) continue;
    elementOf(value).remove();
    elements.delete(id);
  }
}

function curve(start: Point, end: Point): string {
  const middle = (start.x + end.x) / 2;
  return `M${start.x} ${start.y}C${middle} ${start.y} ${middle} ${end.y} ${end.x} ${end.y}`;
}
