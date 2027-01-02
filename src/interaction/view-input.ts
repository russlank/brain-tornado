import type { NodeId, Reference } from '../core/index.ts';
import type { Point } from '../geometry/index.ts';

export type ViewHit =
  | { readonly part: 'node' | 'toggle' | 'notes'; readonly nodeId: NodeId }
  | { readonly part: 'tag'; readonly nodeId: NodeId; readonly tag: string }
  | { readonly part: 'reference'; readonly reference: Reference };

export interface ViewInputTarget {
  hitTest(target: EventTarget | null): ViewHit | undefined;
}

/** What the user can do to a view. Points and distances are CSS pixels within the element. */
export interface ViewActions {
  panBy(delta: Point): void;
  zoomAt(point: Point, factor: number): void;
  select(id: NodeId): void;
  /** Adds a node to the selection or removes it. */
  toggleSelected(id: NodeId): void;
  selectReference(reference: Reference): void;
  editLabel(reference: Reference): void;
  rename(id: NodeId): void;
  toggle(id: NodeId): void;
  openNotes(id: NodeId): void;
  chooseTag(tag: string): void;
}

/** Pixels for one line or page of a mouse wheel that does not report pixels. */
const WHEEL_UNITS = [1, 16, 400];

/** Limits the zoom of a single wheel event, because a notch of some mice counts a lot. */
const MAX_WHEEL_ZOOM = 50;

/**
 * Pointer and wheel input for the view, until the signal is aborted:
 * - drag the background, or drag anywhere with the middle button: pan
 * - wheel: pan; with Ctrl or Cmd, and with a pinch on a trackpad: zoom at the pointer
 * - click a node: select it; with Ctrl, Cmd or Shift: add it to the selection or remove it
 * - click a reference: select it
 * - double-click a node: rename it; a reference: edit its label
 * - click the toggle of a node: collapse or expand it
 * - click the notes mark of a node: open its notes
 * - click the label of a tag: choose that tag
 *
 * Fingers have `attachTouchInput`.
 */
export function attachViewInput(
  element: SVGSVGElement,
  target: ViewInputTarget,
  actions: ViewActions,
  signal: AbortSignal,
): void {
  attachWheel(element, actions, signal);
  attachPanning(element, target, actions, signal);
  element.addEventListener(
    'click',
    (event) => {
      const hit = target.hitTest(event.target);
      const isAdding = event.ctrlKey || event.metaKey || event.shiftKey;
      if (hit?.part === 'node' && isAdding) actions.toggleSelected(hit.nodeId);
      else if (hit) click(hit, actions);
    },
    { signal },
  );
  element.addEventListener(
    'dblclick',
    (event) => {
      const hit = target.hitTest(event.target);
      if (hit) doubleClick(hit, actions);
    },
    { signal },
  );
}

/** What a click or tap does. */
export function click(hit: ViewHit, actions: ViewActions): void {
  if (hit.part === 'reference') actions.selectReference(hit.reference);
  else if (hit.part === 'toggle') actions.toggle(hit.nodeId);
  else if (hit.part === 'notes') actions.openNotes(hit.nodeId);
  else if (hit.part === 'tag') actions.chooseTag(hit.tag);
  else actions.select(hit.nodeId);
}

export function doubleClick(hit: ViewHit, actions: ViewActions): void {
  if (hit.part === 'node') actions.rename(hit.nodeId);
  else if (hit.part === 'reference') actions.editLabel(hit.reference);
}

function attachWheel(element: SVGSVGElement, actions: ViewActions, signal: AbortSignal): void {
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const unit = WHEEL_UNITS[event.deltaMode] ?? 1;
    const [dx, dy] = [event.deltaX * unit, event.deltaY * unit];
    // Browsers report a trackpad pinch as a wheel event with Ctrl.
    if (event.ctrlKey || event.metaKey) {
      const amount = Math.max(-MAX_WHEEL_ZOOM, Math.min(MAX_WHEEL_ZOOM, dy));
      const { left, top } = element.getBoundingClientRect();
      const point = { x: event.clientX - left, y: event.clientY - top };
      actions.zoomAt(point, Math.exp(-amount * 0.005));
    } else if (event.shiftKey && dx === 0) {
      actions.panBy({ x: -dy, y: 0 });
    } else {
      actions.panBy({ x: -dx, y: -dy });
    }
  };
  element.addEventListener('wheel', onWheel, { signal, passive: false });
}

function attachPanning(
  element: SVGSVGElement,
  target: ViewInputTarget,
  actions: ViewActions,
  signal: AbortSignal,
): void {
  let last: { readonly pointerId: number; readonly x: number; readonly y: number } | undefined;

  const start = (event: PointerEvent) => {
    const onBackground = event.button === 0 && !target.hitTest(event.target);
    if (event.pointerType === 'touch' || last || !(onBackground || event.button === 1)) return;
    // Keeps the middle button from starting the browser's own scrolling.
    if (event.button === 1) event.preventDefault();
    last = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    element.setPointerCapture(event.pointerId);
    element.classList.add('bt-panning');
  };
  const move = (event: PointerEvent) => {
    if (event.pointerId !== last?.pointerId) return;
    actions.panBy({ x: event.clientX - last.x, y: event.clientY - last.y });
    last = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };
  // Follows every end: a normal release, a canceled pointer and a capture taken by others.
  const end = (event: PointerEvent) => {
    if (event.pointerId !== last?.pointerId) return;
    last = undefined;
    element.classList.remove('bt-panning');
  };

  element.addEventListener('pointerdown', start, { signal });
  element.addEventListener('pointermove', move, { signal });
  element.addEventListener('lostpointercapture', end, { signal });
}
