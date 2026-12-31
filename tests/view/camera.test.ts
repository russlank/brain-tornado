import { expect, test } from 'vitest';
import {
  centerAt,
  fitCamera,
  fitsView,
  MAX_SCALE,
  MIN_SCALE,
  panBy,
  revealRect,
  toScreen,
  toWorld,
  zoomAt,
} from '../../src/view/index.ts';

const camera = { x: 30, y: -20, scale: 0.5 };

test('screen and world coordinates convert both ways', () => {
  expect(toScreen(camera, { x: 100, y: 200 })).toEqual({ x: 80, y: 80 });
  expect(toWorld(camera, { x: 80, y: 80 })).toEqual({ x: 100, y: 200 });
});

test('panning moves by screen distance at any scale', () => {
  const before = toScreen(camera, { x: 7, y: 7 });
  const after = toScreen(panBy(camera, { x: 10, y: -5 }), { x: 7, y: 7 });
  expect([after.x - before.x, after.y - before.y]).toEqual([10, -5]);
});

test.each([2, 0.3, 1000, 0.0001])('zooming by %d keeps the point under the pointer', (factor) => {
  const pointer = { x: 120, y: 45 };
  const zoomed = zoomAt(camera, pointer, factor);
  const [before, after] = [toWorld(camera, pointer), toWorld(zoomed, pointer)];
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
  expect(zoomed.scale).toBeGreaterThanOrEqual(MIN_SCALE);
  expect(zoomed.scale).toBeLessThanOrEqual(MAX_SCALE);
});

test('a rectangle fits when there is room for it and its margin at this scale', () => {
  const viewport = { width: 120, height: 70 };
  expect(fitsView(camera, { width: 200, height: 100 }, viewport, 10)).toBe(true);
  expect(fitsView(camera, { width: 201, height: 100 }, viewport, 10)).toBe(false);
  expect(fitsView(camera, { width: 200, height: 101 }, viewport, 10)).toBe(false);
});

test('zooming out below the minimum does not zoom in', () => {
  const far = { x: 0, y: 0, scale: 0.02 };
  expect(zoomAt(far, { x: 0, y: 0 }, 0.5).scale).toBe(0.02);
  expect(zoomAt(far, { x: 0, y: 0 }, 2).scale).toBe(0.04);
});

test('fitting shows everything, centered', () => {
  const bounds = { x: -100, y: -1000, width: 400, height: 2000 };
  const fitted = fitCamera(bounds, { width: 800, height: 600 }, 50);
  expect(fitted.scale).toBe(0.25);
  expect(toScreen(fitted, { x: 100, y: 0 })).toEqual({ x: 400, y: 300 });
  expect(toScreen(fitted, { x: 100, y: -1000 }).y).toBe(50);
});

test('fitting does not enlarge and survives a tiny view', () => {
  const small = { x: 0, y: 0, width: 10, height: 10 };
  expect(fitCamera(small, { width: 800, height: 600 }, 50).scale).toBe(1);
  expect(fitCamera(small, { width: 20, height: 20 }, 50).scale).toBeGreaterThan(0);
});

test.each([
  ['inside', { x: 200, y: 100 }, { x: 0, y: 0 }],
  ['left and above', { x: -30, y: 5 }, { x: 50, y: 15 }],
  ['right and below', { x: 790, y: 590 }, { x: -110, y: -50 }],
])('revealing a rectangle %s moves as little as possible', (_name, position, delta) => {
  const rect = { ...position, width: 100, height: 40 };
  const start = { x: 0, y: 0, scale: 1 };
  const margin = 20;
  expect(revealRect(start, rect, { width: 800, height: 600 }, margin)).toEqual({
    ...delta,
    scale: 1,
  });
});

test('revealing a rectangle that is larger than the view shows its start', () => {
  const rect = { x: 500, y: 0, width: 2000, height: 10 };
  const shown = revealRect({ x: 0, y: 0, scale: 1 }, rect, { width: 800, height: 600 }, 20);
  expect(toScreen(shown, rect)).toEqual({ x: 20, y: 20 });
  expect(revealRect(shown, rect, { width: 800, height: 600 }, 20)).toEqual(shown);
});

test('a world point comes into the center at the same scale', () => {
  const moved = centerAt(camera, { x: 40, y: 60 }, { width: 200, height: 100 });
  expect(toScreen(moved, { x: 40, y: 60 })).toEqual({ x: 100, y: 50 });
  expect(moved.scale).toBe(camera.scale);
});
