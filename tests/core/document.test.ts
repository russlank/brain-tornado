import { describe, expect, test } from 'vitest';
import {
  createDocument,
  createRandomId,
  displayTitle,
  type DocumentData,
} from '../../src/core/index.ts';
import { DEFAULT_LIMITS } from '../../src/core/limits.ts';
import { readDocument } from '../../src/core/model/read.ts';
import { outline, sample, snapshotOf, tree } from './helpers.ts';

const issueCodes = (input: unknown, limits = DEFAULT_LIMITS) =>
  readDocument(input, limits).issues?.map((issue) => issue.code) ?? [];

const withRoot = (fields: object): unknown => ({
  documentId: 'doc',
  rootId: 'root',
  nodes: { root: { id: 'root', title: 'Root', children: [], ...fields } },
});

describe('new documents', () => {
  test('contain a valid root', () => {
    const document = snapshotOf(createDocument('Plan'));
    expect(document.size).toBe(1);
    expect(document.get(document.rootId)?.title).toBe('Plan');
  });

  test('random IDs do not repeat', () => {
    expect(new Set(Array.from({ length: 10_000 }, createRandomId)).size).toBe(10_000);
  });
});

describe('queries', () => {
  const document = snapshotOf(sample());

  test('follow the hierarchy in sibling order', () => {
    expect(outline(document)).toBe('root(a(a1 a2 a3) b(b1) c)');
    expect(document.parentOf('a2')).toBe('a');
    expect(document.parentOf('root')).toBeUndefined();
    expect(document.ancestorsOf('a2')).toEqual(['a', 'root']);
    expect(document.descendantsOf('root')).toEqual(['a', 'a1', 'a2', 'a3', 'b', 'b1', 'c']);
  });

  test('reduce a selection to its topmost branches, in reading order', () => {
    expect(document.topmostOf(['c', 'a2', 'x', 'b1', 'a', 'a1'])).toEqual(['a', 'b1', 'c']);
    expect(document.topmostOf(['a', 'root'])).toEqual(['root']);
    expect(document.topmostOf([])).toEqual([]);
  });

  test('extract branches as data, without listing an idea twice', () => {
    const { rootIds, nodes } = document.branchesData(['b', 'x', 'a2', 'b1']);
    expect([rootIds, Object.keys(nodes)]).toEqual([
      ['a2', 'b'],
      ['a2', 'b', 'b1'],
    ]);
  });

  test('have a title to show, even without one of their own', () => {
    expect([' a ', ' \n', '', undefined].map(displayTitle)).toEqual([
      'a',
      'Untitled',
      'Untitled',
      'Untitled',
    ]);
  });

  test('answer for unknown IDs without throwing', () => {
    expect(document.get('x')).toBeUndefined();
    expect(document.childrenOf('x')).toEqual([]);
    expect(document.ancestorsOf('x')).toEqual([]);
    expect(document.descendantsOf('x')).toEqual([]);
  });
});

describe('isolation', () => {
  test('changing the input later does not change the document', () => {
    const metadata = { tags: ['x'] };
    const input = structuredClone(sample()) as DocumentData & { nodes: Record<string, unknown> };
    input.nodes.c = { id: 'c', title: 'c', metadata, children: [] };
    const document = snapshotOf(input);
    metadata.tags.push('y');
    delete input.nodes.a;
    expect(document.get('c')?.metadata).toEqual({ tags: ['x'] });
    expect(document.get('a')).toBeDefined();
  });

  test('results cannot be used to change the document', () => {
    const document = snapshotOf(sample());
    const node = document.get('a') as unknown as { title: string; children: string[] };
    expect(() => (node.title = 'changed')).toThrow(TypeError);
    expect(() => node.children.push('b')).toThrow(TypeError);
    delete (document.toData().nodes as Record<string, unknown>).a;
    expect(document.get('a')).toBeDefined();
  });
});

describe('plain data', () => {
  test('round trips all content, including empty notes', () => {
    const data = {
      documentId: 'doc',
      rootId: 'root',
      nodes: {
        root: { id: 'root', title: '', notes: '', children: ['a'] },
        a: { id: 'a', title: 'Ünï\n🌪', metadata: { n: [1, null, { b: true }] }, children: [] },
      },
      presentation: { layout: 'right' },
    };
    expect(snapshotOf(data).toData()).toStrictEqual(data);
  });

  test('has an order that depends only on the tree', () => {
    const data = sample();
    const reversed = { ...data, nodes: Object.fromEntries(Object.entries(data.nodes).reverse()) };
    expect(JSON.stringify(snapshotOf(reversed).toData())).toBe(
      JSON.stringify(snapshotOf(data).toData()),
    );
  });
});

describe('validation', () => {
  test.each([
    ['missing-node', { ...sample(), rootId: 'x' }],
    ['missing-node', { ...tree({ root: [] }), nodes: { root: { ...sample().nodes.root } } }],
    ['root-has-parent', tree({ root: ['a'], a: ['root'] })],
    ['duplicate-child', tree({ root: ['a', 'a'] })],
    ['multiple-parents', tree({ root: ['a', 'b'], a: ['c'], b: ['c'] })],
    ['orphan-node', tree({ root: [], a: [] })],
    ['cycle', tree({ root: [], a: ['b'], b: ['a'] })],
    ['cycle', tree({ root: [], a: ['a'] })],
  ])('reports %s', (code, data) => {
    expect(issueCodes(data)).toContain(code);
  });

  test('separates orphans from cycles', () => {
    const { issues } = readDocument(
      tree({ root: [], orphan: ['below'], x: ['y'], y: ['x', 'z'] }),
      DEFAULT_LIMITS,
    );
    expect(issues?.map(({ code, nodeId }) => `${code} ${nodeId}`).sort()).toEqual([
      'cycle x',
      'cycle y',
      'cycle z',
      'orphan-node orphan',
    ]);
  });

  test.each([
    ['invalid-structure', null],
    ['invalid-structure', []],
    ['invalid-structure', { documentId: 'doc', rootId: 'root', nodes: [] }],
    ['invalid-structure', { documentId: 'doc', rootId: 'root', nodes: { root: 1 } }],
    ['invalid-structure', withRoot({ children: 'a' })],
    ['invalid-structure', withRoot({ children: [1] })],
    ['unknown-field', { ...sample(), extra: 1 }],
    ['unknown-field', withRoot({ colour: 'red' })],
    ['invalid-id', { ...sample(), documentId: '' }],
    ['invalid-id', { ...sample(), rootId: 7 }],
    ['invalid-id', withRoot({ id: 'other' })],
    ['invalid-id', JSON.parse('{"documentId":"d","rootId":"r","nodes":{"__proto__":{}}}')],
    ['invalid-content', withRoot({ title: 1 })],
    ['invalid-content', withRoot({ notes: null })],
    ['invalid-content', withRoot({ metadata: [] })],
    ['invalid-content', withRoot({ metadata: { f: () => 1 } })],
    ['invalid-content', withRoot({ metadata: { n: NaN } })],
    ['invalid-content', withRoot({ metadata: JSON.parse('{"a":{"__proto__":{"x":1}}}') })],
    ['invalid-content', { ...sample(), presentation: 'right' }],
  ])('reports %s for unreadable data', (code, data) => {
    expect(issueCodes(data)).toContain(code);
  });

  test('enforces limits', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const limits = {
      ...DEFAULT_LIMITS,
      titleLength: 5,
      notesLength: 5,
      metadataValues: 5,
      nodes: 2,
    };
    expect(issueCodes(withRoot({ title: '123456' }), limits)).toEqual(['limit-exceeded']);
    expect(issueCodes(withRoot({ notes: '123456' }), limits)).toEqual(['limit-exceeded']);
    expect(issueCodes(withRoot({ metadata: { a: [1, 2, 3, 4] } }), limits)).toEqual([
      'limit-exceeded',
    ]);
    expect(issueCodes(withRoot({ metadata: circular }))).toEqual(['limit-exceeded']);
    expect(issueCodes(tree({ root: ['a', 'b'] }), limits)).toEqual(['limit-exceeded']);
  });

  test('limits the number of reported issues', () => {
    const nodes = Object.fromEntries(Array.from({ length: 5_000 }, (_, i) => [`n${i}`, null]));
    expect(issueCodes({ documentId: 'doc', rootId: 'n0', nodes })).toHaveLength(100);
  });

  test('handles a very deep tree and a very long cycle', () => {
    const ids = Array.from({ length: 50_000 }, (_, i) => `n${i}`);
    const chain = Object.fromEntries(ids.map((id, i) => [id, ids.slice(i + 1, i + 2)]));
    const document = snapshotOf(tree(chain));
    expect(document.descendantsOf('n0')).toHaveLength(49_999);
    expect(document.ancestorsOf('n49999')).toHaveLength(49_999);

    // Same chain, but the end leads back to its second node and the root is separate.
    const cycle = tree({ ...chain, n0: [], n49999: ['n1'] });
    expect(issueCodes(cycle)[0]).toBe('cycle');
  });
});
