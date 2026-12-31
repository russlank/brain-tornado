import { expect, test } from 'vitest';
import { curveBounds, labelBox, referenceCurve } from '../../src/layout/index.ts';

const box = (x: number, y: number) => ({ x, y, width: 100, height: 40 });
type Box = ReturnType<typeof box>;

const isOnEdge = ({ x, y }: { x: number; y: number }, { x: left, y: top, width, height }: Box) =>
  (x === left || x === left + width) && y > top && y < top + height;

test.each([
  ['beside', box(0, 0), box(300, 10)],
  ['on the left', box(0, 0), box(-300, 10)],
  ['below', box(0, 0), box(0, 200)],
  ['far above', box(0, 0), box(20, -900)],
  ['directly below', box(0, 0), box(0, 48)],
])('connects the edges of two boxes: %s', (_name, from, to) => {
  const curve = referenceCurve(from, to);
  const { start, end } = curve;
  expect(isOnEdge(start, from)).toBe(true);
  expect(isOnEdge(end, to)).toBe(true);
  const bounds = curveBounds(curve);
  for (const { x, y } of [start, end]) {
    expect(x).toBeGreaterThanOrEqual(bounds.x - 1e-6);
    expect(x).toBeLessThanOrEqual(bounds.x + bounds.width + 1e-6);
    expect(y).toBeGreaterThanOrEqual(bounds.y - 1e-6);
    expect(y).toBeLessThanOrEqual(bounds.y + bounds.height + 1e-6);
  }
});

test('leaves from the sides that face each other', () => {
  const sides = (from: Box, to: Box) => {
    const { start, end } = referenceCurve(from, to);
    return [start.x, end.x];
  };
  expect(sides(box(0, 0), box(300, 10))).toEqual([100, 300]);
  expect(sides(box(300, 10), box(0, 0))).toEqual([300, 100]);
  expect(sides(box(0, 0), box(20, 200))).toEqual([100, 120]);
});

test('a label goes to the middle, or where it covers the least', () => {
  const curve = referenceCurve(box(0, 0), box(500, 0));
  const size = { width: 40, height: 20 };
  const middle = labelBox(curve, size, []);
  expect(middle.x + middle.width / 2).toBeCloseTo(300);
  const obstacle = { x: 290, y: -50, width: 60, height: 200 };
  const beside = labelBox(curve, size, [obstacle]);
  expect(beside.x + beside.width <= 290 || beside.x >= 350).toBe(true);
  const everything = { x: -1000, y: -1000, width: 3000, height: 3000 };
  expect(labelBox(curve, size, [everything])).toEqual(middle);
});
