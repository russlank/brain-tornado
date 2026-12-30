import { preorder, type NodeId } from '../core/index.ts';
import { boundsOf, type Point, type Rect, type Size } from '../geometry/index.ts';

/** The visible tree. A collapsed node reports no children. */
export interface LayoutSource {
  readonly rootId: NodeId;
  childrenOf(id: NodeId): readonly NodeId[];
  sizeOf(id: NodeId): Size;
}

export interface LayoutSpacing {
  /** Horizontal distance between a node and its children. */
  readonly level: number;
  /** Smallest vertical distance between neighboring branches. */
  readonly sibling: number;
}

export interface Edge {
  readonly parentId: NodeId;
  readonly childId: NodeId;
  readonly start: Point;
  readonly end: Point;
}

export interface TreeLayout {
  /** Boxes of the visible nodes, each parent before its children, in sibling order. */
  readonly boxes: ReadonlyMap<NodeId, Rect>;
  readonly edges: readonly Edge[];
  readonly bounds: Rect;
}

export const DEFAULT_SPACING: LayoutSpacing = { level: 56, sibling: 14 };

/**
 * Places children to the right of their parent. Every branch gets a horizontal band of its own, as
 * high as its root or all its children, so nodes cannot overlap. The left center of the root is at
 * the origin.
 *
 * A branch grows and shrinks evenly around its top node, so a node stays in place when only its own
 * branch changes, for example when it is collapsed.
 */
export function layoutTree(source: LayoutSource, spacing = DEFAULT_SPACING): TreeLayout {
  const order = preorder(source.rootId, (id) => source.childrenOf(id));
  const bands = measureBands(source, order, spacing.sibling);

  const boxes = new Map<NodeId, Rect>();
  const edges: Edge[] = [];
  const place = (id: NodeId, x: number, bandTop: number) => {
    const size = source.sizeOf(id);
    const y = bandTop + (bandOf(bands, id).height - size.height) / 2;
    boxes.set(id, { x, y, width: size.width, height: size.height });
  };

  const rootBand = bandOf(bands, source.rootId);
  const bandTops = new Map([[source.rootId, -rootBand.height / 2]]);
  place(source.rootId, 0, -rootBand.height / 2);
  for (const parentId of order) {
    const parent = boxes.get(parentId) as Rect;
    const band = bandOf(bands, parentId);
    const start = { x: parent.x + parent.width, y: parent.y + parent.height / 2 };
    const childX = start.x + spacing.level;
    let top = (bandTops.get(parentId) as number) + (band.height - band.childrenHeight) / 2;
    for (const childId of source.childrenOf(parentId)) {
      const { height } = bandOf(bands, childId);
      bandTops.set(childId, top);
      place(childId, childX, top);
      edges.push({ parentId, childId, start, end: { x: childX, y: top + height / 2 } });
      top += height + spacing.sibling;
    }
  }

  // The boxes were created level by level within each parent; list them in reading order.
  const ordered = new Map(order.map((id) => [id, boxes.get(id) as Rect]));
  return { boxes: ordered, edges, bounds: boundsOf(ordered.values()) };
}

interface Band {
  readonly height: number;
  /** Height of all child bands with the gaps between them. */
  readonly childrenHeight: number;
}

function measureBands(
  source: LayoutSource,
  order: readonly NodeId[],
  gap: number,
): ReadonlyMap<NodeId, Band> {
  const bands = new Map<NodeId, Band>();
  // From the end, so that children come before their parent.
  for (const id of order.toReversed()) {
    const children = source.childrenOf(id);
    let childrenHeight = Math.max(0, children.length - 1) * gap;
    for (const child of children) childrenHeight += bandOf(bands, child).height;
    bands.set(id, { height: Math.max(source.sizeOf(id).height, childrenHeight), childrenHeight });
  }
  return bands;
}

function bandOf(bands: ReadonlyMap<NodeId, Band>, id: NodeId): Band {
  return bands.get(id) as Band;
}
