import type { Point } from '../geometry/index.ts';
import type { Curve } from '../layout/index.ts';

// The shapes of lines as SVG path data, the same on the screen and in exported files.

const HEAD = { length: 9, halfWidth: 4.5 };

export function edgePath(start: Point, end: Point): string {
  const middle = (start.x + end.x) / 2;
  const [startControl, endControl] = [
    { x: middle, y: start.y },
    { x: middle, y: end.y },
  ];
  return curvePath({ start, startControl, endControl, end });
}

export function curvePath({ start, startControl, endControl, end }: Curve): string {
  return `M${start.x} ${start.y}C${startControl.x} ${startControl.y} ${endControl.x} ${endControl.y} ${end.x} ${end.y}`;
}

/** The arrowheads of a reference; empty when there are none. A curve is horizontal at its ends. */
export function headsPath({ curve, arrowAtStart, arrowAtEnd }: Arrowheads): string {
  const head = (tip: Point, control: Point) => {
    const back = Math.sign(control.x - tip.x) * HEAD.length;
    return `M${tip.x} ${tip.y}l${back} ${-HEAD.halfWidth}v${2 * HEAD.halfWidth}z`;
  };
  return (
    (arrowAtStart ? head(curve.start, curve.startControl) : '') +
    (arrowAtEnd ? head(curve.end, curve.endControl) : '')
  );
}

export interface Arrowheads {
  readonly curve: Curve;
  readonly arrowAtStart: boolean;
  readonly arrowAtEnd: boolean;
}
