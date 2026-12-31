import { expect, test } from 'vitest';
import { count, factsOf } from '../../src/app/document-facts.ts';
import { createSession } from '../../src/core/index.ts';

test('counts ideas, levels and notes, also after a change', () => {
  const opened = createSession({
    documentId: 'facts',
    rootId: 'root',
    nodes: {
      root: { id: 'root', title: 'Root', children: ['a', 'b'] },
      a: { id: 'a', title: 'A', children: ['deep'], notes: 'Text' },
      b: {
        id: 'b',
        title: 'B',
        children: [],
        notes: '',
        references: [{ toId: 'deep', arrows: 'end' }],
      },
      deep: { id: 'deep', title: 'Deep', children: [] },
    },
  });
  if (!opened.ok) throw new Error(opened.error.message);
  const { session } = opened;
  expect(factsOf(session.document)).toEqual({ ideas: 4, levels: 3, withNotes: 1, references: 1 });
  session.execute({ type: 'delete-branch', nodeId: 'a' });
  expect(factsOf(session.document)).toEqual({ ideas: 2, levels: 2, withNotes: 0, references: 0 });
});

test('writes numbers with their word', () => {
  expect([count(1, 'idea'), count(1234, 'idea'), count(2, 'match', 'matches')]).toEqual([
    '1 idea',
    '1,234 ideas',
    '2 matches',
  ]);
});
