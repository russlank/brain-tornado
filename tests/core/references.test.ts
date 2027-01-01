import { describe, expect, test } from 'vitest';
import {
  createSession,
  readDocument,
  type Arrows,
  type DocumentCommand,
  type DocumentData,
  type DocumentSession,
  type NodeId,
} from '../../src/core/index.ts';
import { counterIds, sample, snapshotOf } from './helpers.ts';

/** Adds references written as `a1>b1` (one arrow), `a1-b1` (none) and `a1=b1` (two). */
function withReferences(...references: string[]): DocumentData {
  const data = sample();
  const nodes = { ...data.nodes };
  for (const text of references) {
    const [, fromId = '', sign = '', toId = ''] = /^(\w+)([>=-])(\w+)$/.exec(text) ?? [];
    const node = nodes[fromId];
    if (!node) throw new Error(text);
    const arrows: Arrows = sign === '>' ? 'end' : sign === '=' ? 'both' : 'none';
    nodes[fromId] = { ...node, references: [...(node.references ?? []), { toId, arrows }] };
  }
  return { ...data, nodes };
}

function open(...references: string[]): DocumentSession {
  const opened = createSession(withReferences(...references), { createId: counterIds() });
  if (!opened.ok) throw new Error(JSON.stringify(opened.error));
  return opened.session;
}

test('a caller cannot change what a document knows about its references', () => {
  const { document } = open('a1>b1');
  (document.referrersOf('b1') as string[]).push('a2');
  expect(document.referencesOf('b1')).toHaveLength(1);
});

test('are listed in the reading order of the ideas where they start', () => {
  expect(open().document.hasReferences).toBe(false);
  const { document } = open('b1>a', 'a2-b', 'a1=b1', 'a1>a2');
  expect(document.hasReferences).toBe(true);
  expect(document.references().map(({ fromId, toId }) => fromId + toId)).toEqual([
    'a1b1',
    'a1a2',
    'a2b',
    'b1a',
  ]);
});

const SIGNS = { none: '-', end: '>', both: '=' };
const shown = ({ document }: DocumentSession) =>
  document.references().map(({ fromId, toId, arrows }) => fromId + SIGNS[arrows] + toId);

const set = (fromId: NodeId, toId: NodeId, arrows: Arrows): DocumentCommand => ({
  type: 'set-reference',
  fromId,
  toId,
  arrows,
});

describe('commands', () => {
  test.each<[string, string[], DocumentCommand, string[]]>([
    ['connect two ideas', [], set('a1', 'b1', 'end'), ['a1>b1']],
    ['an idea has several', ['a1>b1'], set('a1', 'c', 'none'), ['a1>b1', 'a1-c']],
    ['change the arrows', ['a1>b1', 'a1>c'], set('a1', 'b1', 'both'), ['a1=b1', 'a1>c']],
    ['turn a reference round', ['a1>b1'], set('b1', 'a1', 'end'), ['b1>a1']],
    ['a direction makes one of two arrows', ['a1=b1'], set('b1', 'a1', 'end'), ['b1>a1']],
    ['without direction, the start stays', ['a1>b1'], set('b1', 'a1', 'both'), ['a1=b1']],
    ['remove', ['a1>b1', 'c>a'], { type: 'remove-reference', fromId: 'a1', toId: 'b1' }, ['c>a']],
    [
      'remove from the other end',
      ['a1>b1'],
      { type: 'remove-reference', fromId: 'b1', toId: 'a1' },
      [],
    ],
    [
      'deleting an idea removes what leads to it',
      ['c>a1', 'c>b', 'a2>a3'],
      { type: 'delete-branch', nodeId: 'a' },
      ['c>b'],
    ],
    [
      'moving keeps references',
      ['a1>b1'],
      { type: 'move-branch', nodeId: 'a1', parentId: 'c' },
      ['a1>b1'],
    ],
    [
      'editing keeps references',
      ['a1>b1'],
      { type: 'update-node', nodeId: 'a1', changes: { title: 'x' } },
      ['a1>b1'],
    ],
    [
      'a copy has the references inside it',
      ['a1=a2', 'a1>c', 'b>a3'],
      { type: 'duplicate-branches', nodeIds: ['a'] },
      ['a1=a2', 'a1>c', 'b>a3', 'new2=new3'],
    ],
    [
      'copies have the references between them, in both directions',
      ['a1>b1', 'c-a2', 'a3>c'],
      { type: 'duplicate-branches', nodeIds: ['c', 'a2', 'b', 'a1'] },
      // The copies are c, a2, b, b1 and a1, in this order.
      ['a1>b1', 'c-a2', 'a3>c', 'new1-new2', 'new5>new4'],
    ],
    [
      'inserted branches have the references between them',
      [],
      {
        type: 'insert-branches',
        parentId: 'c',
        branches: snapshotOf(withReferences('a1>b1', 'a1>c')).branchesData(['a1', 'b']),
      },
      ['new1>new3'],
    ],
    [
      'a reference of the same batch goes with its idea',
      [],
      {
        type: 'batch',
        commands: [set('c', 'a1', 'end') as never, { type: 'delete-branch', nodeId: 'a' }],
      },
      [],
    ],
  ])('%s', (_, before, command, after) => {
    const session = open(...before);
    const original = session.document.toData();
    expect(session.execute(command)).toMatchObject({ ok: true, changed: true });
    expect(shown(session).sort()).toEqual([...after].sort());
    const changed = session.document.toData();
    session.undo();
    expect(session.document.toData()).toStrictEqual(original);
    session.redo();
    expect(session.document.toData()).toStrictEqual(changed);
  });

  test('nothing changes when the reference is already like that', () => {
    const session = open('a1>b1', 'a2=b1');
    for (const command of [
      set('a1', 'b1', 'end'),
      set('b1', 'a2', 'both'),
      { type: 'remove-reference', fromId: 'a1', toId: 'a2' } as const,
    ]) {
      expect(session.execute(command)).toMatchObject({ ok: true, changed: false });
    }
  });

  test.each<[string, DocumentCommand, string]>([
    ['to itself', set('a', 'a', 'end'), 'self-reference'],
    ['to nothing', set('a', 'x', 'end'), 'unknown-node'],
    ['from nothing', set('x', 'a', 'end'), 'unknown-node'],
    ['other arrows', set('a', 'b', 'start' as Arrows), 'invalid-command'],
    ['remove from nothing', { type: 'remove-reference', fromId: 'a', toId: 'x' }, 'unknown-node'],
  ])('refuses a reference %s', (_, command, code) => {
    expect(open().execute(command)).toMatchObject({ ok: false, error: { code } });
  });

  test('refuses more than the limit, but still changes the arrows', () => {
    const opened = createSession(withReferences('a>b', 'a>c'), { limits: { references: 2 } });
    if (!opened.ok) throw new Error('limit');
    const error = { code: 'limit-exceeded' };
    expect(opened.session.execute(set('a', 'b1', 'end'))).toMatchObject({ ok: false, error });
    expect(opened.session.execute(set('a', 'c', 'none'))).toMatchObject({ ok: true });
  });
});

describe('documents', () => {
  test('finds references from both ends', () => {
    const { document } = open('a1>b1', 'c=a1');
    expect(document.referencesOf('a1')).toEqual([
      { fromId: 'a1', toId: 'b1', arrows: 'end' },
      { fromId: 'c', toId: 'a1', arrows: 'both' },
    ]);
    expect(document.referenceBetween('b1', 'a1')).toEqual(document.referenceBetween('a1', 'b1'));
    expect(document.referenceBetween('b1', 'c')).toBeUndefined();
  });

  test('branches as data have the references among them, but none that lead out', () => {
    const { document } = open('a1>a2', 'a1>b1', 'a3>c');
    const referencesOf = (...ids: NodeId[]) => {
      const { nodes } = document.branchesData(ids);
      expect(nodes.a3).not.toHaveProperty('references');
      return nodes.a1?.references?.map(({ toId }) => toId);
    };
    expect(referencesOf('a')).toEqual(['a2']);
    expect(referencesOf('a', 'b')).toEqual(['a2', 'b1']);
  });

  test('no references and an empty list are the same', () => {
    const data = sample();
    const a = { id: 'a', title: 'a', children: ['a1', 'a2', 'a3'], references: [] };
    const read = readDocument({ ...data, nodes: { ...data.nodes, a } });
    expect(read.value?.toData()).toStrictEqual(open().document.toData());
  });

  test.each<[string, unknown, string]>([
    ['no list', {}, 'invalid-structure'],
    ['no object', [null], 'invalid-structure'],
    ['no target', [{ arrows: 'end' }], 'invalid-structure'],
    ['unknown arrows', [{ toId: 'b', arrows: 'start' }], 'invalid-structure'],
    ['an unknown field', [{ toId: 'b', arrows: 'end', color: 'red' }], 'unknown-field'],
    ['a missing idea', [{ toId: 'x', arrows: 'end' }], 'invalid-reference'],
    ['itself', [{ toId: 'a', arrows: 'end' }], 'invalid-reference'],
    [
      'the same twice',
      [
        { toId: 'b', arrows: 'end' },
        { toId: 'b', arrows: 'none' },
      ],
      'invalid-reference',
    ],
    ['one that leads back', [{ toId: 'c', arrows: 'end' }], 'invalid-reference'],
    ['too many', Array(1001).fill({ toId: 'b', arrows: 'end' }), 'limit-exceeded'],
  ])('refuses %s', (_, references, code) => {
    const data = withReferences('c>a');
    const input = { ...data, nodes: { ...data.nodes, a: { ...data.nodes.a, references } } };
    expect(readDocument(input).issues).toEqual([
      expect.objectContaining({ code, nodeId: expect.stringMatching(/^[ac]$/) as string }),
    ]);
  });

  test('records are frozen', () => {
    const [reference] = open('a>b').document.get('a')?.references ?? [];
    expect(Object.isFrozen(reference)).toBe(true);
  });
});

describe('labels', () => {
  const label = (session: DocumentSession, fromId: NodeId, toId: NodeId, text?: string) =>
    session.execute({
      type: 'set-reference',
      fromId,
      toId,
      arrows: 'end',
      ...(text !== undefined && { label: text }),
    });
  const between = ({ document }: DocumentSession, a: NodeId, b: NodeId) =>
    document.referenceBetween(a, b)?.label;

  test('are set, kept while the arrows change or turn round, and removed when empty', () => {
    const session = open('a1>b1', 'a1>c');
    label(session, 'a1', 'b1', 'needs');
    expect(between(session, 'b1', 'a1')).toBe('needs');
    session.execute(set('a1', 'b1', 'both'));
    session.execute(set('b1', 'a1', 'end'));
    expect(shown(session)).toContain('b1>a1');
    expect(between(session, 'a1', 'b1')).toBe('needs');
    expect(label(session, 'b1', 'a1', 'needs')).toMatchObject({ changed: false });
    label(session, 'b1', 'a1', ' ');
    expect(session.document.get('b1')?.references).toStrictEqual([{ toId: 'a1', arrows: 'end' }]);
    session.undo();
    expect(between(session, 'a1', 'b1')).toBe('needs');
  });

  test('are copied with their branch', () => {
    const session = open('a1>a2');
    label(session, 'a1', 'a2', 'x');
    session.execute({ type: 'duplicate-branches', nodeIds: ['a'] });
    expect(session.document.references().map((reference) => reference.label)).toEqual(['x', 'x']);
  });

  test('are checked', () => {
    const session = open('a1>b1');
    expect(label(session, 'a1', 'b1', 'x'.repeat(1_001))).toMatchObject({
      ok: false,
      error: { code: 'limit-exceeded' },
    });
    expect(label(session, 'a1', 'b1', 1 as never)).toMatchObject({ ok: false });
    const data = withReferences('a1>b1');
    for (const [value, code] of [
      [1, 'invalid-content'],
      ['x'.repeat(1_001), 'limit-exceeded'],
    ]) {
      const a1 = { ...data.nodes.a1, references: [{ toId: 'b1', arrows: 'end', label: value }] };
      const { issues } = readDocument({ ...data, nodes: { ...data.nodes, a1 } });
      expect(issues?.map((issue) => issue.code)).toEqual([code]);
    }
  });
});
