import { expect, test } from 'vitest';
import { findText, type DocumentData } from '../../src/core/index.ts';
import { sample, snapshotOf } from './helpers.ts';

const data = sample();
const withTexts = (texts: Record<string, { title?: string; notes?: string }>): DocumentData => ({
  ...data,
  nodes: Object.fromEntries(
    Object.entries(data.nodes).map(([id, node]) => [id, { ...node, title: '-', ...texts[id] }]),
  ),
});
const find = (texts: Parameters<typeof withTexts>[0], text: string) =>
  findText(snapshotOf(withTexts(texts)), text);

test('finds titles and notes in reading order', () => {
  const texts = { b1: { title: 'Plan' }, a2: { notes: 'the plan' }, root: { title: 'Plans' } };
  expect(find(texts, 'plan')).toEqual([{ nodeId: 'root' }, { nodeId: 'a2' }, { nodeId: 'b1' }]);
});

test('finds labels of references after the idea where they start', () => {
  const document = snapshotOf({
    ...data,
    nodes: {
      ...data.nodes,
      a1: {
        id: 'a1',
        title: 'Needs',
        children: [],
        references: [
          { toId: 'b', arrows: 'end', label: 'nééds' },
          { toId: 'c', arrows: 'none', label: 'helps' },
          { toId: 'a2', arrows: 'none' },
        ],
      },
      c: {
        id: 'c',
        title: 'c',
        children: [],
        references: [{ toId: 'a3', arrows: 'both', label: 'needs' }],
      },
    },
  });
  expect(findText(document, 'needs')).toEqual([
    { nodeId: 'a1' },
    { fromId: 'a1', toId: 'b' },
    { fromId: 'c', toId: 'a3' },
  ]);
});

test.each([
  ['CAFE', 'Café'],
  ['café', 'cafe'],
  ['two words', 'two\nwords'],
  ['  edge ', 'edge'],
  ['كتاب', 'كِتَاب'],
  ['a.*', 'a.*b'],
])('%j finds %j', (text, title) => expect(find({ a: { title } }, text)).toEqual([{ nodeId: 'a' }]));

test.each([
  ['', 'anything'],
  [' \n', 'any thing'],
  ['.*', 'text'],
  ['कि', 'का'],
])('%j does not find %j', (text, title) => expect(find({ a: { title } }, text)).toEqual([]));
