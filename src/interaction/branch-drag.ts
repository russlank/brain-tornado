import type { NodeId } from '../core/index.ts';
import type { Point } from '../geometry/index.ts';
import type { ViewInputTarget } from './view-input.ts';

/** Receives a drag gesture. After `start`, exactly one of `drop` and `cancel` follows. */
export interface DragHandler {
  start(nodeId: NodeId): void;
  /** The pointer is at this point, in CSS pixels within the element. */
  move(point: Point): void;
  drop(): void;
  cancel(): void;
}

/** Distance in pixels before a press becomes a drag, so that a click with a shaky hand is a click. */
const DRAG_THRESHOLD = 5;

/**
 * Recognizes dragging a node with the main button; `attachTouchInput` does it for fingers. Escape, a lost pointer and aborting the signal
 * cancel the drag. Returns a function that cancels the current drag, if there is one.
 */
export function attachBranchDrag(
  element: SVGSVGElement,
  target: ViewInputTarget,
  handler: DragHandler,
  signal: AbortSignal,
): () => void {
  interface Press {
    readonly pointerId: number;
    readonly nodeId: NodeId;
    readonly x: number;
    readonly y: number;
  }
  let press: Press | undefined;
  let isDragging = false;

  const end = (finish?: () => void) => {
    const { pointerId } = press ?? {};
    const wasDragging = isDragging;
    press = undefined;
    isDragging = false;
    if (pointerId !== undefined && element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
    if (wasDragging) finish?.();
  };
  const cancel = () => end(() => handler.cancel());

  const onDown = (event: PointerEvent) => {
    if (isDragging || event.pointerType === 'touch') return;
    const hit = target.hitTest(event.target);
    if (event.button !== 0 || hit?.part !== 'node') return;
    press = {
      pointerId: event.pointerId,
      nodeId: hit.nodeId,
      x: event.clientX,
      y: event.clientY,
    };
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== press?.pointerId) return;
    // The release of a press that left the window is never reported.
    if ((event.buttons & 1) === 0) return cancel();
    if (!isDragging) {
      const distance = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      if (distance < DRAG_THRESHOLD) return;
      isDragging = true;
      // Captured only now, because a capture would redirect the click of a simple press.
      element.setPointerCapture(press.pointerId);
      handler.start(press.nodeId);
    }
    const { left, top } = element.getBoundingClientRect();
    handler.move({ x: event.clientX - left, y: event.clientY - top });
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerId === press?.pointerId) end(() => handler.drop());
  };
  const onLost = (event: PointerEvent) => {
    if (event.pointerId === press?.pointerId) cancel();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isDragging) return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  };

  element.addEventListener('pointerdown', onDown, { signal });
  element.addEventListener('pointermove', onMove, { signal });
  // A press that never became a drag may end outside the element.
  window.addEventListener('pointerup', onUp, { signal });
  window.addEventListener('pointercancel', onLost, { signal });
  element.addEventListener('lostpointercapture', onLost, { signal });
  window.addEventListener('keydown', onKeyDown, { signal, capture: true });
  signal.addEventListener('abort', cancel);
  return cancel;
}
