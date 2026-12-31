import { centerOf, type Point, type Rect, type Size } from '../geometry/index.ts';

/**
 * Which part of the diagram is shown. World coordinates are those of the layout; screen coordinates
 * are CSS pixels from the top left corner of the view: `screen = world * scale + offset`.
 */
export interface Camera extends Point {
  readonly scale: number;
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;

export function toWorld(camera: Camera, screen: Point): Point {
  return { x: (screen.x - camera.x) / camera.scale, y: (screen.y - camera.y) / camera.scale };
}

export function toScreen(camera: Camera, world: Point): Point {
  return { x: world.x * camera.scale + camera.x, y: world.y * camera.scale + camera.y };
}

export function panBy(camera: Camera, delta: Point): Camera {
  return { ...camera, x: camera.x + delta.x, y: camera.y + delta.y };
}

/** Changes the scale while the world point under `screen` stays where it is. */
export function zoomAt(camera: Camera, screen: Point, factor: number): Camera {
  // Fitting a huge diagram may go below the minimum; zooming out must not then jump back in.
  const minimum = Math.min(MIN_SCALE, camera.scale);
  const scale = Math.min(MAX_SCALE, Math.max(minimum, camera.scale * factor));
  const world = toWorld(camera, screen);
  return { x: screen.x - world.x * scale, y: screen.y - world.y * scale, scale };
}

/** Shows all of `bounds` in the center of the view, without enlarging it. */
export function fitCamera(bounds: Rect, viewport: Size, padding: number): Camera {
  const available = (length: number) => Math.max(1, length - 2 * padding);
  const scale = Math.min(
    1,
    available(viewport.width) / Math.max(1, bounds.width),
    available(viewport.height) / Math.max(1, bounds.height),
  );
  const center = centerOf(bounds);
  return {
    x: viewport.width / 2 - center.x * scale,
    y: viewport.height / 2 - center.y * scale,
    scale,
  };
}

/** Puts a world point into the center of the view. */
export function centerAt(camera: Camera, world: Point, viewport: Size): Camera {
  return {
    ...camera,
    x: viewport.width / 2 - world.x * camera.scale,
    y: viewport.height / 2 - world.y * camera.scale,
  };
}

/** Whether a world rectangle can be shown completely without changing the scale. */
export function fitsView({ scale }: Camera, rect: Size, viewport: Size, margin: number): boolean {
  return (
    rect.width * scale <= viewport.width - 2 * margin &&
    rect.height * scale <= viewport.height - 2 * margin
  );
}

/** Moves the camera as little as possible so that a world rectangle is inside the view. */
export function revealRect(camera: Camera, rect: Rect, viewport: Size, margin: number): Camera {
  const start = toScreen(camera, rect);
  const shift = (from: number, length: number, available: number) => {
    const toStart = margin - from;
    const toEnd = available - margin - (from + length);
    // When there is not enough room, the start of the rectangle counts more than its end.
    return toStart > 0 ? toStart : Math.max(toStart, Math.min(0, toEnd));
  };
  return panBy(camera, {
    x: shift(start.x, rect.width * camera.scale, viewport.width),
    y: shift(start.y, rect.height * camera.scale, viewport.height),
  });
}
