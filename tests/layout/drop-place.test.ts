import { expect, test } from 'vitest';
import { findDropPlace, layoutTree } from '../../src/layout/index.ts';

const spacing = { level: 40, sibling: 10 };
const children: Record<string, string[]> = { root: ['a', 'b'] };
// root: x 0..100, y -15..15; a: x 140..240, y -35..-5; b: x 140..240, y 5..35
const layout = layoutTree(
  {
    rootId: 'root',
    childrenOf: (id) => children[id] ?? [],
    sizeOf: () => ({ width: 100, height: 30 }),
  },
  spacing,
);

test.each<[string, number, number, string | undefined]>([
  ['upper edge', 190, -33, 'a before'],
  ['middle', 190, -20, 'a child'],
  ['lower edge', 190, -7, 'a after'],
  ['right of the node', 260, -33, 'a child'],
  ['just above the node', 190, -39, 'a before'],
  ['gap, upper half', 190, -1, 'a after'],
  ['gap, lower half', 190, 1, 'b before'],
  ['just left of the node', 132, 20, 'b child'],
  ['upper edge of the root', 50, -14, 'root child'],
  ['between root and children', 120, 0, 'root child'],
  ['far away', 500, 500, undefined],
  ['too far below', 190, 41, undefined],
])('%s', (_name, x, y, expected) => {
  const place = findDropPlace(layout, 'root', { x, y }, spacing);
  expect(place && `${place.targetId} ${place.position}`).toBe(expected);
});
