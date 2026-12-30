import { describe, expect, test } from 'vitest';
import type { NodeId } from '../../src/core/index.ts';
import type { Rect, Size } from '../../src/geometry/index.ts';
import { DEFAULT_SPACING, layoutTree, type LayoutSource } from '../../src/layout/index.ts';

type Tree = Record<NodeId, NodeId[]>;

function layout(tree: Tree, sizes: Record<NodeId, Size> = {}) {
  const source: LayoutSource = {
    rootId: Object.keys(tree)[0] as NodeId,
    childrenOf: (id) => tree[id] ?? [],
    sizeOf: (id) => sizes[id] ?? { width: 100, height: 30 },
  };
  return layoutTree(source, { level: 50, sibling: 10 });
}

/** Sweeps from left to right, so that large trees stay fast to check. */
function overlaps(boxes: ReadonlyMap<NodeId, Rect>): string[] {
  const found: string[] = [];
  let active: [NodeId, Rect][] = [];
  for (const [id, box] of [...boxes].sort(([, a], [, b]) => a.x - b.x)) {
    active = active.filter(([, other]) => other.x + other.width > box.x);
    for (const [otherId, other] of active) {
      if (box.y < other.y + other.height && other.y < box.y + box.height) {
        found.push(`${otherId} ${id}`);
      }
    }
    active.push([id, box]);
  }
  return found;
}

describe('positions', () => {
  test('children are to the right, in order, centered on their parent', () => {
    const { boxes, edges, bounds } = layout({ root: ['a', 'b'] });
    expect(Object.fromEntries(boxes)).toEqual({
      root: { x: 0, y: -15, width: 100, height: 30 },
      a: { x: 150, y: -35, width: 100, height: 30 },
      b: { x: 150, y: 5, width: 100, height: 30 },
    });
    expect(edges).toEqual([
      { parentId: 'root', childId: 'a', start: { x: 100, y: 0 }, end: { x: 150, y: -20 } },
      { parentId: 'root', childId: 'b', start: { x: 100, y: 0 }, end: { x: 150, y: 20 } },
    ]);
    expect(bounds).toEqual({ x: 0, y: -35, width: 250, height: 70 });
  });

  test('children of a taller parent are centered on it', () => {
    const { boxes } = layout({ root: ['a'] }, { root: { width: 80, height: 200 } });
    expect(boxes.get('root')?.y).toBe(-100);
    expect(boxes.get('a')).toMatchObject({ x: 130, y: -15 });
  });

  test('a node stays in place when its own branch changes', () => {
    const tree = { root: ['a', 'b', 'c'], b: ['b1', 'b2', 'b3'], b2: ['x', 'y'], c: ['c1'] };
    for (const id of ['b', 'b2', 'c']) {
      const collapsed = layout({ ...tree, [id]: [] }).boxes.get(id);
      expect(collapsed, id).toEqual(layout(tree).boxes.get(id));
    }
  });

  test('boxes are listed in reading order', () => {
    const { boxes } = layout({ root: ['a', 'b'], a: ['a1', 'a2'], b: ['b1'] });
    expect([...boxes.keys()]).toEqual(['root', 'a', 'a1', 'a2', 'b', 'b1']);
  });

  test('a single node', () => {
    const { boxes, edges } = layout({ root: [] });
    expect([boxes.size, edges.length]).toEqual([1, 0]);
  });
});

describe('no overlap', () => {
  const chain = Object.fromEntries(
    Array.from({ length: 20_000 }, (_, i) => [`n${i}`, i < 19_999 ? [`n${i + 1}`] : []]),
  );
  const wide = { root: Array.from({ length: 5_000 }, (_, i) => `c${i}`) };
  test.each<[string, Tree, Record<NodeId, Size>]>([
    ['deep', chain, {}],
    ['wide', wide, {}],
    [
      'asymmetric, with a tall leaf next to a large branch',
      { root: ['tall', 'b', 'c'], b: ['b1', 'b2', 'b3'], b2: ['x', 'y'], c: ['c1'] },
      { tall: { width: 400, height: 300 }, b2: { width: 300, height: 10 } },
    ],
  ])('%s', (_name, tree, sizes) => {
    expect(overlaps(layout(tree, sizes).boxes)).toEqual([]);
  });

  test('irregular trees and sizes, also when branches are collapsed', () => {
    for (let variant = 1; variant <= 20; variant++) {
      const tree: Tree = { n0: [] };
      const sizes: Record<NodeId, Size> = {};
      for (let i = 1; i < 300; i++) {
        const parent = `n${(i * variant * 7919) % i}`;
        (tree[parent] ??= []).push(`n${i}`);
        sizes[`n${i}`] = { width: 20 + ((i * 37) % 300), height: 10 + ((i * variant * 53) % 120) };
      }
      const expanded = layout(tree, sizes).boxes;
      expect([expanded.size, overlaps(expanded)]).toEqual([300, []]);
      const collapsed = layout({ ...tree, n1: [], n2: [] }, sizes).boxes;
      expect(overlaps(collapsed)).toEqual([]);
    }
  });

  test('neighbors keep the configured distance', () => {
    const { boxes } = layoutTree({
      rootId: 'root',
      childrenOf: (id) => (id === 'root' ? ['a', 'b'] : []),
      sizeOf: () => ({ width: 10, height: 10 }),
    });
    const [a, b] = [boxes.get('a') as Rect, boxes.get('b') as Rect];
    expect(b.y - (a.y + a.height)).toBe(DEFAULT_SPACING.sibling);
    expect(a.x - 10).toBe(DEFAULT_SPACING.level);
  });
});
