import type { Rect } from '../geometry/index.ts';
import { DEFAULT_SPACING, type Curve, type DropPlace } from '../layout/index.ts';
import { NODE_STYLE } from './style.ts';
import { createSvg } from './svg.ts';
import { curvePath } from './visible-references.ts';

const MARKER = { width: 60, height: 6 };
const HALO = 5;

/**
 * Draws where a dragged branch would go: a bar at the new position, joined to the new parent. A
 * place that is not allowed gets a frame in the error color instead.
 */
export function drawDropPreview(
  position: DropPlace['position'],
  target: Rect,
  /** The node that would become the parent; undefined when the drop is not allowed. */
  parent: Rect | undefined,
): SVGElement[] {
  if (!parent) return [frame(target, 'bt-drop-forbidden')];
  const bar = barAt(position, target);
  const start = { x: parent.x + parent.width, y: parent.y + parent.height / 2 };
  return [
    frame(parent, 'bt-drop-parent'),
    createSvg('path', {
      class: 'bt-drop-edge',
      d: `M${start.x} ${start.y}L${bar.x} ${bar.y + bar.height / 2}`,
    }),
    createSvg('rect', { class: 'bt-drop-marker', rx: MARKER.height / 2, ...bar }),
  ];
}

/** Draws a reference that has no end yet, or leads to the idea that would be chosen. */
export function drawReferencePreview(from: Rect, curve: Curve | undefined): SVGElement[] {
  const start = frame(from, 'bt-drop-parent');
  if (!curve) return [start];
  return [start, createSvg('path', { class: 'bt-drop-reference', d: curvePath(curve) })];
}

function barAt(position: DropPlace['position'], target: Rect): Rect {
  if (position === 'child') {
    const x = target.x + target.width + DEFAULT_SPACING.level / 2;
    return { x, y: target.y + (target.height - MARKER.height) / 2, ...MARKER };
  }
  const gap = (DEFAULT_SPACING.sibling + MARKER.height) / 2;
  const y = position === 'before' ? target.y - gap : target.y + target.height + gap - MARKER.height;
  return { x: target.x, y, width: target.width, height: MARKER.height };
}

function frame({ x, y, width, height }: Rect, className: string): SVGRectElement {
  return createSvg('rect', {
    class: className,
    x: x - HALO,
    y: y - HALO,
    width: width + 2 * HALO,
    height: height + 2 * HALO,
    rx: NODE_STYLE.cornerRadius + HALO,
  });
}
