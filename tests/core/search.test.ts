import { expect, test } from 'vitest';
import { findNodes, type DocumentData } from '../../src/core/index.ts';
import { sample, snapshotOf } from './helpers.ts';

const data = sample();
const withTexts = (texts: Record<string, { title?: string; notes?: string }>): DocumentData => ({
  ...data,
  nodes: Object.fromEntries(
    Object.entries(data.nodes).map(([id, node]) => [id, { ...node, title: '-', ...texts[id] }]),
  ),
});
const find = (texts: Parameters<typeof withTexts>[0], text: string) =>
  findNodes(snapshotOf(withTexts(texts)), text);

test('finds titles and notes in reading order', () => {
  const texts = { b1: { title: 'Plan' }, a2: { notes: 'the plan' }, root: { title: 'Plans' } };
  expect(find(texts, 'plan')).toEqual(['root', 'a2', 'b1']);
});

test.each([
  ['CAFE', 'Café'],
  ['café', 'cafe'],
  ['two words', 'two\nwords'],
  ['  edge ', 'edge'],
  ['كتاب', 'كِتَاب'],
  ['a.*', 'a.*b'],
])('%j finds %j', (text, title) => expect(find({ a: { title } }, text)).toEqual(['a']));

test.each([
  ['', 'anything'],
  [' \n', 'any thing'],
  ['.*', 'text'],
  ['कि', 'का'],
])('%j does not find %j', (text, title) => expect(find({ a: { title } }, text)).toEqual([]));
