import type { IdeaNode, NodeId, Reference } from '../core/index.ts';
import type { Rect, Size } from '../geometry/index.ts';
import { labelBox, referenceCurve, type DropPlace, type TreeLayout } from '../layout/index.ts';
import type { Camera } from '../view/index.ts';
import { describeNode } from './describe-node.ts';
import type { DiagramSource } from './diagram-source.ts';
import { drawDropPreview, drawReferencePreview } from './drop-preview.ts';
import { NodeElement } from './node-element.ts';
import { edgePath } from './paths.ts';
import { ReferenceElement } from './reference-element.ts';
import { createScene, type Place, type Scene } from './scene.ts';
import { createSizers, type Sizers } from './sizers.ts';
import { DEFAULT_FONT_FAMILY, DIAGRAM_CSS, TEXT_STYLE } from './style.ts';
import { arrangeChildren, createSvg, setAttributes } from './svg.ts';
import { lineKeyOf } from './visible-references.ts';

export interface DiagramOptions {
  readonly label?: string;
  /** CSS font family for titles. */
  readonly fontFamily?: string;
  /** Whether the labels of tags are places of their own that can be clicked. */
  readonly canChooseTags?: boolean;
}

/** What is at a place in the diagram. */
export type DiagramHit =
  | { readonly part: 'node' | 'toggle' | 'notes'; readonly nodeId: NodeId }
  | { readonly part: 'tag'; readonly nodeId: NodeId; readonly tag: string }
  | { readonly part: 'reference'; readonly reference: Reference };

/** A drag in progress, as the diagram shows it. */
export interface DragPreview {
  readonly draggedIds: readonly NodeId[];
  readonly place: DropPlace | undefined;
  /** The node that would become the parent; undefined when the drop is not allowed. */
  readonly parentId: NodeId | undefined;
}

let diagramCount = 0;

/**
 * Draws one view as SVG that fills a container, which must be positioned. It keeps only derived
 * data, all of which is rebuilt from the document, and it never changes the document or the view.
 */
export class SvgDiagram {
  readonly svg: SVGSVGElement;
  readonly fontFamily: string;
  readonly #canChooseTags: boolean;
  readonly #viewport = createSvg('g', { class: 'bt-viewport', role: 'none' });
  readonly #edgesLayer = createSvg('g', { class: 'bt-edges', 'aria-hidden': 'true' });
  readonly #referencesLayer = createSvg('g', { class: 'bt-references', 'aria-hidden': 'true' });
  readonly #nodesLayer = createSvg('g', { class: 'bt-nodes', role: 'none' });
  readonly #dropLayer = createSvg('g', { class: 'bt-drop', 'aria-hidden': 'true' });
  #sizers: Sizers;
  readonly #nodes = new Map<NodeId, NodeElement>();
  readonly #edges = new Map<NodeId, SVGPathElement>();
  readonly #references = new Map<string, ReferenceElement>();
  readonly #idPrefix = `bt-${++diagramCount}-`;
  #elementCount = 0;
  #selectedIds: readonly NodeId[] = [];
  #selectedReference: Reference | undefined;
  #draggedIds: readonly NodeId[] = [];
  #scene: Scene | undefined;

  constructor(container: Element, options: DiagramOptions = {}) {
    this.fontFamily = options.fontFamily ?? DEFAULT_FONT_FAMILY;
    this.#canChooseTags = options.canChooseTags ?? false;
    this.#sizers = createSizers(this.fontFamily);
    this.svg = createSvg('svg', {
      class: 'bt-diagram',
      role: 'tree',
      tabindex: 0,
      'aria-multiselectable': 'true',
      'aria-label': options.label ?? 'Idea diagram',
    });
    this.svg.classList.toggle('bt-can-choose-tags', this.#canChooseTags);
    this.svg.style.font = `${TEXT_STYLE.fontSize}px ${this.fontFamily}`;
    const style = createSvg('style');
    style.textContent = DIAGRAM_CSS;
    this.#viewport.append(
      this.#edgesLayer,
      this.#referencesLayer,
      this.#nodesLayer,
      this.#dropLayer,
    );
    this.svg.append(style, this.#viewport);
    container.append(this.svg);
  }

  /** Bounds of everything visible in world coordinates. */
  get bounds(): Rect {
    return this.#scene?.bounds ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  get size(): Size {
    const { width, height } = this.svg.getBoundingClientRect();
    return { width, height };
  }

  /** The current layout; undefined before the first `render`. */
  get layout(): TreeLayout | undefined {
    return this.#scene?.layout;
  }

  /** Layout and colors of the last `render`. */
  get scene(): Scene | undefined {
    return this.#scene;
  }

  /** Measures again on the next `render`, for use after a font has loaded. */
  forgetMeasurements(): void {
    this.#sizers = createSizers(this.fontFamily);
  }

  /** Lays out the visible tree and updates the elements that differ. */
  render(source: DiagramSource): void {
    this.#scene = createScene(source, this.#sizers);
    const { layout, places } = this.#scene;
    this.#updateNodes(source, layout, places);
    this.#updateEdges(layout, places);
    this.#updateReferences(this.#scene);
    this.setSelection(this.#selectedIds, this.#selectedReference);
  }

  setCamera({ x, y, scale }: Camera): void {
    setAttributes(this.#viewport, { transform: `translate(${x} ${y}) scale(${scale})` });
  }

  /** Marks the selected nodes, of which the last one is the active node, or a selected reference. */
  setSelection(ids: readonly NodeId[], reference?: Reference): void {
    const activeId = ids.at(-1);
    for (const id of this.#selectedIds) this.#nodes.get(id)?.setSelected(false, false);
    for (const id of ids) this.#nodes.get(id)?.setSelected(true, id === activeId);
    this.#selectedIds = ids;
    this.#selectedReference = reference;
    this.#markReferences();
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
    const target = place && this.layout?.boxes.get(place.targetId);
    const parent = parentId === undefined ? undefined : this.layout?.boxes.get(parentId);
    this.#dropLayer.replaceChildren(
      ...(place && target ? drawDropPreview(place.position, target, parent) : []),
    );
    this.svg.classList.toggle('bt-dragging', preview !== undefined);
    this.svg.classList.toggle('bt-drop-invalid', target !== undefined && parent === undefined);
  }

  /** Shows a reference that is being added, to a target if there is one, or removes its traces. */
  showNewReference(ends?: { readonly fromId: NodeId; readonly toId: NodeId | undefined }): void {
    const from = ends && this.layout?.boxes.get(ends.fromId);
    const to = ends?.toId === undefined ? undefined : this.layout?.boxes.get(ends.toId);
    const curve = from && to && from !== to ? referenceCurve(from, to) : undefined;
    this.#dropLayer.replaceChildren(...(from ? drawReferencePreview(from, curve) : []));
    this.svg.classList.toggle('bt-referring', ends !== undefined);
  }

  /** Where the title of a visible idea is. */
  titleBoxOf(node: IdeaNode): Rect | undefined {
    const box = this.#scene?.layout.boxes.get(node.id);
    return box && { ...box, height: this.#sizers.cards.cardOf(node).title.size.height };
  }

  /** Where the label of a reference is, or would be; undefined when its line is not shown. */
  labelBoxOf({ fromId, toId }: Reference): Rect | undefined {
    const line = this.#scene?.references.get(lineKeyOf(fromId, toId));
    return (
      line && (line.label?.box ?? labelBox(line.curve, this.#sizers.labels.measure('').size, []))
    );
  }

  hitTest(target: EventTarget | null): DiagramHit | undefined {
    if (!(target instanceof Element) || !this.svg.contains(target)) return undefined;
    const key = target.closest('[data-reference]')?.getAttribute('data-reference');
    const line = key ? this.#scene?.references.get(key) : undefined;
    if (line) return { part: 'reference', reference: line.references[0] };
    const nodeId = target.closest('[data-node-id]')?.getAttribute('data-node-id');
    if (nodeId === null || nodeId === undefined) return undefined;
    if (target.closest('.bt-toggle')) return { nodeId, part: 'toggle' };
    const tag = target.closest('[data-tag]')?.getAttribute('data-tag');
    if (tag && this.#canChooseTags) return { nodeId, part: 'tag', tag };
    return { nodeId, part: target.closest('.bt-notes') ? 'notes' : 'node' };
  }

  #updateNodes(source: DiagramSource, layout: TreeLayout, places: Scene['places']): void {
    const { document } = source;
    removeMissing(this.#nodes, layout.boxes, ({ group }) => group);
    for (const [id, box] of layout.boxes) {
      let element = this.#nodes.get(id);
      if (!element) {
        element = new NodeElement(id, `${this.#idPrefix}${++this.#elementCount}`);
        this.#nodes.set(id, element);
      }
      const node = document.get(id) as IdeaNode;
      const collapsed = source.isCollapsed(id);
      const card = this.#sizers.cards.cardOf(node);
      const { branch, ...position } = places.get(id) as Place;
      element.update({
        ...position,
        branchClass: branchClassOf(branch),
        box,
        title: node.title,
        hasNotes: Boolean(node.notes),
        description: describeNode(document, id, card.noteTags),
        card,
        isOnTheWay: source.isOnTheWay(id),
        collapsed: node.children.length ? collapsed : undefined,
        hiddenCount: collapsed ? document.descendantsOf(id).length : 0,
      });
    }
    const inOrder = [...layout.boxes.keys()].map((id) => this.#nodes.get(id) as NodeElement);
    arrangeChildren(
      this.#nodesLayer,
      inOrder.map(({ group }) => group),
    );
  }

  #updateReferences({ references }: Scene): void {
    removeMissing(this.#references, references, ({ group }) => group);
    for (const [key, reference] of references) {
      let element = this.#references.get(key);
      if (!element) {
        element = new ReferenceElement(key);
        this.#references.set(key, element);
        this.#referencesLayer.append(element.group);
      }
      element.update(reference);
    }
  }

  #markReferences(): void {
    const selectedIds = new Set(this.#selectedIds);
    const selected = this.#selectedReference;
    const selectedKey = selected && lineKeyOf(selected.fromId, selected.toId);
    for (const [key, element] of this.#references) {
      const line = this.#scene?.references.get(key);
      if (!line) continue;
      element.setSelected(
        key === selectedKey,
        selectedIds.has(line.fromId) || selectedIds.has(line.toId),
      );
    }
  }

  #updateEdges(layout: TreeLayout, places: Scene['places']): void {
    // An edge is identified by its child, because every child has exactly one.
    removeMissing(this.#edges, places, (path) => path);
    for (const { childId, start, end } of layout.edges) {
      let path = this.#edges.get(childId);
      if (!path) {
        path = createSvg('path', { 'data-edge-to': childId });
        this.#edges.set(childId, path);
        this.#edgesLayer.append(path);
      }
      const branchClass = branchClassOf(places.get(childId)?.branch) ?? '';
      setAttributes(path, { class: `bt-edge ${branchClass}`, d: edgePath(start, end) });
    }
  }
}

function branchClassOf(branch: number | undefined): string | undefined {
  return branch === undefined ? undefined : `bt-branch-${branch}`;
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
