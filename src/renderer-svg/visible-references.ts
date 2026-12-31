import type { DocumentSnapshot, NodeId, Reference } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import { curveBounds, referenceCurve, type Curve, type TreeLayout } from '../layout/index.ts';

/** A line for one reference, or for several that look the same because of collapsed branches. */
export interface VisibleReference {
  /** The reference itself, or the first of several. */
  readonly reference: Reference;
  /** The nodes at the ends of the line: the ideas, or the collapsed ones that hide them. */
  readonly fromId: NodeId;
  readonly toId: NodeId;
  readonly arrowAtStart: boolean;
  readonly arrowAtEnd: boolean;
  readonly curve: Curve;
}

/** Finds the lines to draw, by a key that identifies each. */
export function visibleReferencesOf(
  document: DocumentSnapshot,
  { boxes }: TreeLayout,
): Map<string, VisibleReference> {
  const visible = (id: NodeId) =>
    boxes.has(id) ? id : (document.ancestorsOf(id).find((above) => boxes.has(above)) as NodeId);
  const lines = new Map<string, VisibleReference>();
  for (const reference of document.references()) {
    const { arrows } = reference;
    const [fromId, toId] = [visible(reference.fromId), visible(reference.toId)];
    // Everything happens inside one collapsed branch.
    if (fromId === toId) continue;

    const reverseKey = keyOf(toId, fromId);
    const reverse = lines.get(reverseKey);
    const key = reverse ? reverseKey : keyOf(fromId, toId);
    const known = reverse ?? lines.get(key);
    const atFrom = arrows === 'both';
    const atTo = arrows !== 'none';
    lines.set(key, {
      ...(known ?? {
        reference,
        fromId,
        toId,
        curve: referenceCurve(boxes.get(fromId) as Rect, boxes.get(toId) as Rect),
      }),
      arrowAtStart: known?.arrowAtStart || (reverse ? atTo : atFrom),
      arrowAtEnd: known?.arrowAtEnd || (reverse ? atFrom : atTo),
    });
  }
  return lines;
}

export function boundsOfReferences(lines: Iterable<VisibleReference>): Rect[] {
  return [...lines].map(({ curve }) => curveBounds(curve));
}

const HEAD = { length: 9, halfWidth: 4.5 };

export function curvePath({ start, startControl, endControl, end }: Curve): string {
  return `M${start.x} ${start.y}C${startControl.x} ${startControl.y} ${endControl.x} ${endControl.y} ${end.x} ${end.y}`;
}

/** Path of the arrowheads; empty when there are none. The curve is horizontal at its ends. */
export function headsPath({ curve, arrowAtStart, arrowAtEnd }: VisibleReference): string {
  const head = (tip: Curve['start'], control: Curve['start']) => {
    const back = Math.sign(control.x - tip.x) * HEAD.length;
    return `M${tip.x} ${tip.y}l${back} ${-HEAD.halfWidth}v${2 * HEAD.halfWidth}z`;
  };
  return (
    (arrowAtStart ? head(curve.start, curve.startControl) : '') +
    (arrowAtEnd ? head(curve.end, curve.endControl) : '')
  );
}

function keyOf(fromId: NodeId, toId: NodeId): string {
  return JSON.stringify([fromId, toId]);
}
