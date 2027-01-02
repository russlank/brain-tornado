import type { NodeId, Reference } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';
import { curveBounds, labelBox, referenceCurve, type TreeLayout } from '../layout/index.ts';
import type { DiagramSource } from './diagram-source.ts';
import type { Arrowheads } from './paths.ts';
import type { SizedText, TextSizer } from './text-sizer.ts';

/** The ends of a line: the ideas, or the collapsed ones that hide them. */
interface LineEnds {
  readonly fromId: NodeId;
  readonly toId: NodeId;
  /** Several when collapsed branches make their lines the same. */
  readonly references: readonly [Reference, ...Reference[]];
}

/** The line for one or several references. */
export interface VisibleReference extends LineEnds, Arrowheads {
  /** Missing when there is none, and when the line stands for several references. */
  readonly label?: { readonly text: string; readonly sized: SizedText; readonly box: Rect };
}

/**
 * Finds the lines to draw, by the key of their ends. There is none to an idea that a filter hides,
 * because what is visible above it does not stand for it alone.
 */
export function visibleReferencesOf(
  source: DiagramSource,
  { boxes }: TreeLayout,
  sizer: TextSizer,
): Map<string, VisibleReference> {
  const { document } = source;
  const visible = (id: NodeId) => {
    if (boxes.has(id)) return id;
    const above = document.ancestorsOf(id).find((other) => boxes.has(other)) as NodeId;
    return source.isCollapsed(above) ? above : undefined;
  };
  const hasArrowAt = (end: NodeId, { fromId, toId, arrows }: Reference) =>
    (arrows !== 'none' && visible(toId) === end) || (arrows === 'both' && visible(fromId) === end);

  const obstacles = [...boxes.values()];
  const lines = new Map<string, VisibleReference>();
  for (const [key, ends] of groupByEnds(document.references(), visible)) {
    const { fromId, toId, references } = ends;
    const curve = referenceCurve(boxes.get(fromId) as Rect, boxes.get(toId) as Rect);
    const text = references.length === 1 ? references[0].label : undefined;
    const sized = text === undefined ? undefined : sizer.measure(text);
    const box = sized && labelBox(curve, sized.size, obstacles);
    // The next label does not cover this one.
    if (box) obstacles.push(box);
    lines.set(key, {
      ...ends,
      curve,
      arrowAtStart: references.some((reference) => hasArrowAt(fromId, reference)),
      arrowAtEnd: references.some((reference) => hasArrowAt(toId, reference)),
      ...(text !== undefined && sized && box && { label: { text, sized, box } }),
    });
  }
  return lines;
}

/** Leaves out what happens inside one collapsed branch, and what has no visible end. */
function groupByEnds(
  references: readonly Reference[],
  visible: (id: NodeId) => NodeId | undefined,
): Map<string, LineEnds> {
  const groups = new Map<string, LineEnds & { readonly references: Reference[] }>();
  for (const reference of references) {
    const [fromId, toId] = [visible(reference.fromId), visible(reference.toId)];
    if (fromId === undefined || toId === undefined || fromId === toId) continue;
    const key = lineKeyOf(fromId, toId);
    const known = groups.get(key);
    if (known) known.references.push(reference);
    else groups.set(key, { fromId, toId, references: [reference] });
  }
  return groups;
}

/** Identifies the line between two visible ideas, whichever way it leads. */
export function lineKeyOf(a: NodeId, b: NodeId): string {
  return JSON.stringify(a < b ? [a, b] : [b, a]);
}

export function boundsOfReferences(lines: Iterable<VisibleReference>): Rect[] {
  return [...lines].flatMap(({ curve, label }) => [
    curveBounds(curve),
    ...(label ? [label.box] : []),
  ]);
}
