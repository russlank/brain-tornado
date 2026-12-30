import type { Point } from '../geometry/index.ts';

/**
 * Pressing or dragging on the map calls `goTo` with the point, in CSS pixels within the element,
 * until the signal is aborted.
 */
export function attachMapInput(
  element: HTMLElement,
  goTo: (point: Point) => void,
  signal: AbortSignal,
): void {
  const follow = (event: PointerEvent) => {
    const { left, top } = element.getBoundingClientRect();
    goTo({ x: event.clientX - left, y: event.clientY - top });
  };
  const start = (event: PointerEvent) => {
    if (event.button !== 0) return;
    // Otherwise the diagram would lose the keyboard focus.
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    follow(event);
  };
  const move = (event: PointerEvent) => {
    if (element.hasPointerCapture(event.pointerId)) follow(event);
  };
  element.addEventListener('pointerdown', start, { signal });
  element.addEventListener('mousedown', (event) => event.preventDefault(), { signal });
  element.addEventListener('pointermove', move, { signal });
}
