import type { NodeId } from '../core/index.ts';
import type { Point, Rect } from '../geometry/index.ts';
import { DEFAULT_SPACING, type TreeLayout } from './tree-layout.ts';

/** A place next to or inside a visible node, where something can be dropped. */
export interface DropPlace {
  readonly targetId: NodeId;
  readonly position: 'before' | 'after' | 'child';
}

/** The upper and lower parts of a node that mean before and after it. */
const EDGE_SHARE = 0.3;

/**
 * Finds the drop place at a point in world coordinates. The upper edge of a node means before it,
 * the lower edge after it, and the middle or the space to its right means a new child.
 */
export function findDropPlace(
  layout: TreeLayout,
  rootId: NodeId,
  point: Point,
  spacing = DEFAULT_SPACING,
): DropPlace | undefined {
  // The surroundings of a node count too, but never more than the node that is really there.
  const targetId =
    findBox(layout, point, { left: 0, right: 0, vertical: 0 }) ??
    findBox(layout, point, {
      left: spacing.level / 4,
      right: (spacing.level * 3) / 4,
      vertical: spacing.sibling / 2,
    });
  if (targetId === undefined) return undefined;
  const box = layout.boxes.get(targetId) as Rect;
  const share = (point.y - box.y) / box.height;
  const isBeside = point.x > box.x + box.width;
  if (targetId === rootId || isBeside) return { targetId, position: 'child' };
  if (share < EDGE_SHARE) return { targetId, position: 'before' };
  return { targetId, position: share > 1 - EDGE_SHARE ? 'after' : 'child' };
}

function findBox(
  layout: TreeLayout,
  { x, y }: Point,
  margin: { readonly left: number; readonly right: number; readonly vertical: number },
): NodeId | undefined {
  for (const [id, box] of layout.boxes) {
    if (
      x >= box.x - margin.left &&
      x <= box.x + box.width + margin.right &&
      y >= box.y - margin.vertical &&
      y <= box.y + box.height + margin.vertical
    ) {
      return id;
    }
  }
  return undefined;
}
