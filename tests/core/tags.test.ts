import { expect, test } from 'vitest';
import { splitAtTags, tagsInUse, tagsOf } from '../../src/core/index.ts';
import { snapshotOf, tree } from './helpers.ts';

test.each([
  ['#garden', ['#garden']],
  ['Plan (#garden, #food).', ['#garden', '#food']],
  ['#two-words #under_score #v0.8.1', ['#two-words', '#under_score', '#v0.8.1']],
  ['The end #done. Next', ['#done']],
  ['#done- #done', ['#done']],
  ['#Été #حديقة #计划', ['#Été', '#حديقة', '#计划']],
  ['#Garden #garden #GARDEN', ['#Garden']],
])('%j has the tags %j', (text, tags) => expect(tagsOf(text)).toEqual(tags));

test.each(['C#', 'C#sharp', '#12', '# heading', '## heading', '##garden', 'a#b', '&#xe9;'])(
  '%j has no tags',
  (text) => expect(tagsOf(text)).toEqual([]),
);

test('addresses have no tags', () =>
  expect(tagsOf('https://example.org/page#top and https://example.org/#top')).toEqual([]));

test('splits a text without losing anything', () => {
  const text = 'Plan #garden, C# #food';
  const parts = splitAtTags(text);
  expect(parts.map((part) => part.text).join('')).toBe(text);
  expect(parts.filter(({ isTag }) => isTag).map((part) => part.text)).toEqual(['#garden', '#food']);
  expect(splitAtTags('')).toEqual([]);
});

test('lists the tags of a document, the most used ones first', () => {
  const { nodes, ...rest } = tree({ root: ['a', 'b'] });
  const change = (id: string, title: string, notes?: string) => ({
    ...nodes[id],
    id,
    title,
    children: nodes[id]?.children ?? [],
    ...(notes && { notes }),
  });
  const document = snapshotOf({
    ...rest,
    nodes: {
      root: change('root', 'Plan #garden'),
      a: change('a', 'Herbs #Food', '#food #water'),
      b: change('b', 'Beans #food'),
    },
  });
  expect(tagsInUse(document)).toEqual(['#Food', '#garden', '#water']);
  expect(tagsInUse(document, { notes: false })).toEqual(['#Food', '#garden']);
});
