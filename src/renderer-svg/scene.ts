import type { DocumentSnapshot, NodeId } from '../core/index.ts';
import { boundsOf, type Point, type Rect } from '../geometry/index.ts';
import { layoutTree, type Edge, type TreeLayout } from '../layout/index.ts';
import { BRANCH_COLORS } from './style.ts';
import type { TextSizers } from './text-sizer.ts';
import {
  boundsOfReferences,
  visibleReferencesOf,
  type VisibleReference,
} from './visible-references.ts';

/** What the diagram needs to know about the view it shows. */
export interface DiagramSource {
  readonly document: DocumentSnapshot;
  isCollapsed(id: NodeId): boolean;
  visibleChildrenOf(id: NodeId): readonly NodeId[];
}

/** Where everything is. The live diagram and exported files are both drawn from this. */
export interface Scene {
  readonly layout: TreeLayout;
  readonly places: ReadonlyMap<NodeId, Place>;
  /** They follow the layout and do not influence it. */
  readonly references: ReadonlyMap<string, VisibleReference>;
  /** Around everything that is drawn. */
  readonly bounds: Rect;
}

export function createScene(source: DiagramSource, { titles, labels }: TextSizers): Scene {
  const { document } = source;
  titles.startPass();
  labels.startPass();
  const layout = layoutTree({
    rootId: document.rootId,
    childrenOf: (id) => source.visibleChildrenOf(id),
    sizeOf: (id) => titles.measure(document.get(id)?.title ?? '').size,
  });
  const references = visibleReferencesOf(document, layout, labels);
  return {
    layout,
    places: placesOf(document.rootId, layout.edges),
    references,
    bounds: boundsOf([layout.bounds, ...boundsOfReferences(references.values())]),
  };
}

/** Path of an edge. */
export function curve(start: Point, end: Point): string {
  const middle = (start.x + end.x) / 2;
  return `M${start.x} ${start.y}C${middle} ${start.y} ${middle} ${end.y} ${end.x} ${end.y}`;
}

export interface Place {
  readonly level: number;
  readonly position: number;
  readonly siblingCount: number;
  /** Number of the main branch, which gives it its color; undefined for the root. */
  readonly branch: number | undefined;
}

/** Position of every node in the hierarchy. Each main branch passes its color on. */
function placesOf(rootId: NodeId, edges: readonly Edge[]): Map<NodeId, Place> {
  const siblingCounts = new Map<NodeId, number>();
  for (const { parentId } of edges) {
    siblingCounts.set(parentId, (siblingCounts.get(parentId) ?? 0) + 1);
  }
  const places = new Map<NodeId, Place>([
    [rootId, { level: 1, position: 1, siblingCount: 1, branch: undefined }],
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
      branch: parent.branch ?? (position - 1) % BRANCH_COLORS,
    });
  }
  return places;
}
