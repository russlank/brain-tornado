import type { NodeId } from '../core/index.ts';
import type { Point, Size } from '../geometry/index.ts';
import type { DragHandler } from './branch-drag.ts';
import {
  click,
  doubleClick,
  type ViewActions,
  type ViewHit,
  type ViewInputTarget,
} from './view-input.ts';

/** A drag that begins by holding a node. After `hold` comes `start`, or `cancel`. */
export interface HoldHandler extends DragHandler {
  /** The node can be dragged now. Shows the user that waiting was long enough. */
  hold(nodeId: NodeId): void;
}

/** Milliseconds until a press holds a node, and between the two taps of a double tap. */
const HOLD_TIME = 400;
const DOUBLE_TAP_TIME = 350;
/** Pixels that a finger may move during a tap or hold, and between two taps. */
const TAP_RADIUS = 10;
const DOUBLE_TAP_RADIUS = 25;
/** A drag this close to an edge moves the view, at most by this many pixels in a frame. */
const EDGE = 48;
const MAX_EDGE_SPEED = 12;

type Gesture =
  | { readonly kind: 'none' | 'view' | 'drag' }
  | { readonly kind: 'press'; readonly start: Point; readonly timer: number | undefined }
  | { readonly kind: 'hold'; readonly start: Point; readonly nodeId: NodeId };

/**
 * Fingers on the diagram, until the signal is aborted:
 * - one finger moves the view, wherever it starts; two also zoom
 * - hold a node, then move: drag it; near an edge, the view follows. A second finger cancels
 * - hold a node, then release: add it to the selection or remove it
 * - tap: the same as a click; tap twice: rename, or edit the label of a reference
 *
 * The other input ignores fingers. Returns a function that cancels a drag in progress.
 */
export function attachTouchInput(
  element: SVGSVGElement,
  target: ViewInputTarget,
  actions: ViewActions,
  handler: HoldHandler,
  signal: AbortSignal,
): () => void {
  /** Where the fingers are, in CSS pixels within the element. */
  const fingers = new Map<number, Point>();
  let gesture: Gesture = { kind: 'none' };
  let lastTap: { readonly point: Point; readonly time: number } | undefined;
  /** What the first finger came down on. */
  let pressed: { readonly point: Point; readonly hit: ViewHit | undefined } | undefined;
  /** The click that is expected comes from a finger. */
  let isTouch = false;
  /** The fingers have done something else than a tap, so that a click must not follow. */
  let wasGesture = false;

  const pointOf = ({ clientX, clientY }: MouseEvent): Point => {
    const { left, top } = element.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  /**
   * Browsers report a tap beside a small target as a tap on it. Here, that would collapse a branch
   * when the user taps the end of its title. The small targets are large enough by themselves.
   */
  const hitAt = ({ clientX, clientY }: MouseEvent): ViewHit | undefined => {
    const root = element.getRootNode();
    return root instanceof Document || root instanceof ShadowRoot
      ? target.hitTest(root.elementFromPoint(clientX, clientY))
      : undefined;
  };
  const become = (next: Gesture) => {
    if (gesture.kind === 'press') clearTimeout(gesture.timer);
    if (next.kind !== 'none' && next.kind !== 'press') wasGesture = true;
    gesture = next;
  };
  const cancel = () => {
    const { kind } = gesture;
    if (kind !== 'hold' && kind !== 'drag') return;
    // The finger that is still there goes on by moving the view.
    become({ kind: 'view' });
    handler.cancel();
  };

  const press = (start: Point, hit: ViewHit | undefined): Gesture => {
    if (hit?.part !== 'node') return { kind: 'press', start, timer: undefined };
    const { nodeId } = hit;
    const hold = () => {
      become({ kind: 'hold', start, nodeId });
      handler.hold(nodeId);
    };
    return { kind: 'press', start, timer: setTimeout(hold, HOLD_TIME) };
  };

  const onDown = (event: PointerEvent) => {
    isTouch = event.pointerType === 'touch';
    if (!isTouch) return;
    const point = pointOf(event);
    fingers.set(event.pointerId, point);
    if (fingers.size === 1) {
      wasGesture = false;
      pressed = { point, hit: hitAt(event) };
      become(press(point, pressed.hit));
    } else {
      cancel();
      become({ kind: 'view' });
    }
  };

  const onMove = (event: PointerEvent) => {
    if (!fingers.has(event.pointerId)) return;
    const before = gripOf(fingers);
    const point = pointOf(event);
    fingers.set(event.pointerId, point);
    if (gesture.kind === 'press' || gesture.kind === 'hold') {
      if (distance(gesture.start, point) < TAP_RADIUS) return;
      if (gesture.kind === 'hold') {
        const { nodeId } = gesture;
        become({ kind: 'drag' });
        handler.start(nodeId);
        requestAnimationFrame(followEdge);
      } else become({ kind: 'view' });
    }
    if (gesture.kind === 'drag') handler.move(point);
    else moveView(before, gripOf(fingers));
  };

  const moveView = (from: Grip, to: Grip) => {
    actions.panBy({ x: to.center.x - from.center.x, y: to.center.y - from.center.y });
    if (from.spread > 0 && to.spread > 0) actions.zoomAt(to.center, to.spread / from.spread);
  };

  /** Without this, a branch could only go to places that are on the screen. */
  const followEdge = () => {
    const [point] = fingers.values();
    if (gesture.kind !== 'drag' || !point) return;
    const delta = edgeSpeed(point, { width: element.clientWidth, height: element.clientHeight });
    if (delta.x !== 0 || delta.y !== 0) {
      actions.panBy(delta);
      handler.move(point);
    }
    requestAnimationFrame(followEdge);
  };

  const onUp = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    const finished = gesture;
    // After two fingers, the other one goes on.
    if (fingers.size > 0) return;
    become({ kind: 'none' });
    if (finished.kind === 'drag') handler.drop();
    else if (finished.kind === 'hold') {
      handler.cancel();
      actions.toggleSelected(finished.nodeId);
    }
  };
  const onLost = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    cancel();
    if (fingers.size === 0) become({ kind: 'none' });
  };

  /** Comes before the listeners for the mouse, which get no clicks from fingers. */
  const onClick = (event: MouseEvent) => {
    if (!isTouch) return;
    event.stopImmediatePropagation();
    if (wasGesture || !pressed) return;
    const { point, hit } = pressed;
    const tap = { point, time: event.timeStamp };
    const isSecond =
      lastTap !== undefined &&
      tap.time - lastTap.time < DOUBLE_TAP_TIME &&
      distance(tap.point, lastTap.point) < DOUBLE_TAP_RADIUS;
    lastTap = isSecond ? undefined : tap;
    if (!hit) return;
    const isEditable = hit.part === 'node' || hit.part === 'reference';
    if (isSecond && isEditable) doubleClick(hit, actions);
    else click(hit, actions);
  };
  // Not all browsers report two taps as a double-click, so the clicks are counted above.
  const onDoubleClick = (event: MouseEvent) => {
    if (isTouch) event.stopImmediatePropagation();
  };
  // Holding a finger would open a menu of the browser.
  const onContextMenu = (event: MouseEvent) => {
    if (isTouch) event.preventDefault();
  };

  element.addEventListener('pointerdown', onDown, { signal });
  element.addEventListener('pointermove', onMove, { signal });
  window.addEventListener('pointerup', onUp, { signal });
  window.addEventListener('pointercancel', onLost, { signal });
  element.addEventListener('click', onClick, { signal, capture: true });
  element.addEventListener('dblclick', onDoubleClick, { signal, capture: true });
  element.addEventListener('contextmenu', onContextMenu, { signal });
  signal.addEventListener('abort', () => {
    cancel();
    become({ kind: 'none' });
  });
  return cancel;
}

/** What the fingers hold together: their center, and how far they are from it on average. */
interface Grip {
  readonly center: Point;
  readonly spread: number;
}

function gripOf(fingers: ReadonlyMap<number, Point>): Grip {
  const points = [...fingers.values()];
  const average = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const center = { x: average(points.map(({ x }) => x)), y: average(points.map(({ y }) => y)) };
  return { center, spread: average(points.map((point) => distance(point, center))) };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** How the view has to move in this frame; faster, the closer the finger is to an edge. */
function edgeSpeed({ x, y }: Point, { width, height }: Size): Point {
  const along = (position: number, length: number) => {
    const inside = Math.min(position, length - position);
    const share = Math.min(1, Math.max(0, (EDGE - inside) / EDGE));
    return share * MAX_EDGE_SPEED * (position < length / 2 ? 1 : -1);
  };
  return { x: along(x, width), y: along(y, height) };
}
