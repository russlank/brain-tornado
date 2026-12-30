import { describe, expect, test } from 'vitest';
import { createSession, type DocumentData } from '../../src/core/index.ts';
import { jsonCodec } from '../../src/formats/index.ts';

const DATA: DocumentData = {
  documentId: 'doc-1',
  rootId: 'root',
  presentation: { layout: 'right', colors: { b: '#123456', a: null } },
  nodes: {
    root: { id: 'root', title: 'Ideas', children: ['b', '10', 'a'] },
    b: { id: 'b', title: 'Two\nlines "é" 😀 </script>', notes: '', children: [] },
    '10': { id: '10', title: '', notes: 'Text\r\nmore\u2028', children: ['constructor'] },
    constructor: { id: 'constructor', title: 'x', metadata: { list: [1, [true]] }, children: [] },
    a: { id: 'a', title: '\ud800', metadata: {}, children: [] },
  },
};

function encode(data: DocumentData): string {
  const opened = createSession(data);
  if (!opened.ok) throw new Error(JSON.stringify(opened.error));
  const result = jsonCodec.encode(opened.session.document);
  if (!result.ok) throw new Error('Not encoded');
  return result.text;
}

/** The message of the first error; undefined when the source is accepted. */
function errorOf(source: unknown): string | undefined {
  const result = jsonCodec.decode(typeof source === 'string' ? source : JSON.stringify(source));
  return result.ok ? undefined : result.diagnostics[0]?.message;
}

test('a round trip keeps every value, ID and order', () => {
  const text = encode(DATA);
  const result = jsonCodec.decode(`\uFEFF${text}`);
  expect(result.ok && result.document.toData()).toEqual(DATA);
  expect(result.diagnostics).toEqual([]);
  expect(result.ok && encode(result.document.toData())).toBe(text);
});

test('the file format is stable', () => {
  const { root, b } = DATA.nodes;
  const nodes = { b: { children: [], title: 'B', id: 'b' }, root: { ...root, children: ['b'] } };
  expect(b).toBeDefined();
  expect(encode({ nodes, rootId: 'root', documentId: 'd' } as DocumentData)).toBe(`{
  "schemaVersion": 1,
  "documentId": "d",
  "rootId": "root",
  "nodes": {
    "root": {
      "id": "root",
      "title": "Ideas",
      "children": [
        "b"
      ]
    },
    "b": {
      "id": "b",
      "title": "B",
      "children": []
    }
  }
}
`);
});

describe('refuses', () => {
  const file = { schemaVersion: 1, ...DATA };
  const withRoot = (root: object) => ({
    schemaVersion: 1,
    documentId: 'd',
    rootId: 'r',
    nodes: { r: { id: 'r', title: '', children: [], ...root } },
  });

  test.each<[string, unknown, RegExp]>([
    ['text that is not JSON', '{"schemaVersion": 1,', /not valid JSON/],
    ['an empty file', '', /not valid JSON/],
    ['other JSON', { name: 'x' }, /not a BrainTornado document/],
    ['a list', [], /not a BrainTornado document/],
    ['null', 'null', /not a BrainTornado document/],
    ['a newer version', { ...file, schemaVersion: 2 }, /version 2 is not supported/],
    ['a version as text', { ...file, schemaVersion: '1' }, /version "1" is not supported/],
    ['unknown fields', { ...file, extra: 1 }, /Unknown field "extra"/],
    ['unknown fields of an idea', withRoot({ color: 'red' }), /Unknown field "color" \(idea "r"\)/],
    ['a missing root', { ...file, rootId: 'x' }, /root node does not exist/],
    ['a cycle', withRoot({ children: ['r'] }), /root is a child/],
    ['a title that is not text', withRoot({ title: { toString: 1 } }), /title must be text/],
    ['a title that is too long', withRoot({ title: 'x'.repeat(10_001) }), /longer than/],
    ['a prototype key as ID', JSON.stringify(file).replaceAll('"b"', '"__proto__"'), /__proto__/],
    [
      'a prototype key in metadata',
      JSON.stringify(withRoot({ metadata: { a: { b: 1 } } })).replace('"b"', '"__proto__"'),
      /__proto__/,
    ],
    [
      'deep metadata',
      // As text, because writing such a value would exceed the call stack of the test itself.
      JSON.stringify(withRoot({ metadata: { a: 0 } })).replace(
        '"a":0',
        `"a":${'['.repeat(100_000)}${']'.repeat(100_000)}`,
      ),
      /deeply|not valid JSON/,
    ],
  ])('%s', (_name, source, message) => {
    expect(errorOf(source)).toMatch(message);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

test('reads a very deep document', () => {
  const nodes = Object.fromEntries(
    Array.from({ length: 50_000 }, (_, i) => [
      `n${i}`,
      { id: `n${i}`, title: '', children: i < 49_999 ? [`n${i + 1}`] : [] },
    ]),
  );
  expect(errorOf({ schemaVersion: 1, documentId: 'd', rootId: 'n0', nodes })).toBeUndefined();
});
