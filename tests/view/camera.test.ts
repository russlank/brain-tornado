import { expect, test } from 'vitest';
import {
  fitCamera,
  MAX_SCALE,
  MIN_SCALE,
  panBy,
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
