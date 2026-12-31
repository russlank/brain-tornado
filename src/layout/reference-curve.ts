import {
  boundsOf,
  centeredAt,
  overlapOf,
  type Point,
  type Rect,
  type Size,
} from '../geometry/index.ts';

/** A cubic Bézier curve. At both ends it runs horizontally. */
export interface Curve {
  readonly start: Point;
  readonly startControl: Point;
  readonly endControl: Point;
  readonly end: Point;
}

/** Share of the height between the middle of a node, where its edges are, and its references. */
const OFFSET = 0.3;
/** Smallest horizontal distance for a curve that goes from one side to the other. */
const MIN_GAP = 24;
const BULGE = { min: 36, max: 160, share: 0.25 };

/**
 * Finds the way of a reference between two nodes. It leaves from the sides that face each other. When
 * one node is above the other, it goes around them on the right, where there is usually more room.
 */
export function referenceCurve(from: Rect, to: Rect): Curve {
  const [fromRight, toRight] = [from.x + from.width, to.x + to.width];
  const startY = attachmentOf(from, to);
  const endY = attachmentOf(to, from);
  const curve = (startX: number, startControlX: number, endControlX: number, endX: number) => ({
    start: { x: startX, y: startY },
    startControl: { x: startControlX, y: startY },
    endControl: { x: endControlX, y: endY },
    end: { x: endX, y: endY },
  });

  const isRight = to.x - fromRight >= MIN_GAP;
  if (isRight || from.x - toRight >= MIN_GAP) {
    const [startX, endX] = isRight ? [fromRight, to.x] : [from.x, toRight];
    const middle = (startX + endX) / 2;
    return curve(startX, middle, middle, endX);
  }
  const bulge = Math.min(BULGE.max, BULGE.min + Math.abs(endY - startY) * BULGE.share);
  const outside = Math.max(fromRight, toRight) + bulge;
  return curve(fromRight, outside, outside, toRight);
}

/** Places for a label along the curve, best first. */
const LABEL_PLACES = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82];

/** Finds the place on the curve where a label covers the least of the obstacles. */
export function labelBox(curve: Curve, size: Size, obstacles: readonly Rect[]): Rect {
  let best: Rect | undefined;
  let leastCovered = Infinity;
  for (const place of LABEL_PLACES) {
    const box = centeredAt(pointAt(curve, place), size);
    const covered = obstacles.reduce((sum, obstacle) => sum + overlapOf(box, obstacle), 0);
    if (covered >= leastCovered) continue;
    best = box;
    leastCovered = covered;
    if (covered === 0) break;
  }
  return best as Rect;
}

/** The bounds of the line itself, which are smaller than those of its control points. */
export function curveBounds(curve: Curve): Rect {
  const steps = 16;
  const points = Array.from({ length: steps + 1 }, (_, i) => pointAt(curve, i / steps));
  return boundsOf(points.map((point) => ({ ...point, width: 0, height: 0 })));
}

function pointAt({ start, startControl, endControl, end }: Curve, t: number): Point {
  const along = (axis: keyof Point) =>
    (1 - t) ** 3 * start[axis] +
    3 * (1 - t) ** 2 * t * startControl[axis] +
    3 * (1 - t) * t ** 2 * endControl[axis] +
    t ** 3 * end[axis];
  return { x: along('x'), y: along('y') };
}

/** The height at which a reference leaves a node: on the side of the other one. */
function attachmentOf(box: Rect, other: Rect): number {
  const isBelow = other.y + other.height / 2 >= box.y + box.height / 2;
  return box.y + box.height * (0.5 + (isBelow ? OFFSET : -OFFSET));
}
