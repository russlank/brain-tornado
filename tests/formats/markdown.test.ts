import { describe, expect, test } from 'vitest';
import { readDocument, type DocumentSnapshot, type IdeaNode } from '../../src/core/index.ts';
import { markdownCodec, type DiagnosticCode } from '../../src/formats/index.ts';

/** An idea as `title` or `[title, notes, ...children]`. */
type Shape = string | ShapeWithDetails;
interface ShapeWithDetails extends ReadonlyArray<Shape | undefined> {
  readonly 0: string;
  readonly 1: string | undefined;
}

function documentOf(shape: Shape, extra: object = {}): DocumentSnapshot {
  const nodes: Record<string, IdeaNode> = {};
  const add = (idea: Shape): string => {
    const [title, notes, ...children] = typeof idea === 'string' ? [idea, undefined] : idea;
    const id = `n${Object.keys(nodes).length}`;
    nodes[id] = { id, title, children: [] };
    nodes[id] = {
      id,
      title,
      ...(notes !== undefined && { notes }),
      children: (children as Shape[]).map(add),
    };
    return id;
  };
  const { value, issues } = readDocument({ documentId: 'd', rootId: add(shape), nodes, ...extra });
  if (!value) throw new Error(JSON.stringify(issues));
  return value;
}

function shapeOf(document: DocumentSnapshot, id = document.rootId): Shape {
  const node = document.get(id) as IdeaNode;
  const children = node.children.map((child) => shapeOf(document, child));
  return children.length === 0 && node.notes === undefined
    ? node.title
    : [node.title, node.notes, ...children];
}

function decode(source: string) {
  const result = markdownCodec.decode(source, { fallbackTitle: 'File' });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  const codes = result.diagnostics.map(({ code }) => code);
  return { shape: shapeOf(result.document), codes, diagnostics: result.diagnostics };
}

function encode(document: DocumentSnapshot) {
  const result = markdownCodec.encode(document);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result;
}

describe('reading', () => {
  test.each<[string, string, Shape, DiagnosticCode[]]>([
    ['empty file', '', 'File', ['no-title']],
    ['title only', '# Title\n', 'Title', []],
    ['underlined title', 'Title\n=====', 'Title', []],
    [
      'nested list',
      '# T\n\n- a\n  - b\n    - c\n- d',
      ['T', undefined, ['a', undefined, ['b', undefined, 'c']], 'd'],
      [],
    ],
    ['headings', '# T\n## a\n### b\n## c', ['T', undefined, ['a', undefined, 'b'], 'c'], []],
    [
      'skipped heading levels',
      '# T\n#### a\n## b\n###### c\n### d',
      ['T', undefined, 'a', ['b', undefined, 'c', 'd']],
      [],
    ],
    [
      'headings and lists',
      '# T\n- x\n## a\n- b\n  - c\n## d',
      ['T', undefined, 'x', ['a', undefined, ['b', undefined, 'c']], 'd'],
      [],
    ],
    ['no title', '- a\n- b', ['File', undefined, 'a', 'b'], ['no-title']],
    ['only text', 'one\ntwo\n\nthree', ['File', 'one\ntwo\n\nthree'], ['no-title']],
    ['title after other ideas', '- a\n\n# T\n- b', ['T', undefined, 'a', 'b'], []],
    [
      'several titles',
      '# T\n## a\n# U\n## b',
      ['T', undefined, 'a', ['U', undefined, 'b']],
      ['several-titles'],
    ],
    ['numbered list', '# T\n3. a\n4. b', ['T', undefined, 'a', 'b'], ['numbers-removed']],
    ['text under headings', '# T\nintro\n## a\nmore', ['T', 'intro', ['a', 'more']], []],
    [
      'text in items',
      '# T\n- a\n\n  one\n\n  two\n  - b',
      ['T', undefined, ['a', 'one\n\ntwo', 'b']],
      [],
    ],
    ['text after a list', '# T\n- a\n\nafter', ['T', 'after', 'a'], ['moved-to-notes']],
    ['empty items', '# T\n-\n- a\n-\n  - b', ['T', undefined, '', 'a', ['', undefined, 'b']], []],
    ['wrapped lines', '# T\n- a\n  b\nc\\\n  d', ['T', undefined, 'a b c\nd'], []],
    ['tabs', '# T\n-\ta\n\t- b\n\n\t\ttext', ['T', undefined, ['a', undefined, ['b', 'text']]], []],
    ['heading in an item', '- # a\n  text', ['File', undefined, ['a', 'text']], ['no-title']],
    ['Windows line breaks', '# T\r\n- a\r\n  - b\r\n', ['T', undefined, ['a', undefined, 'b']], []],
    ['byte order mark', '\uFEFF# T', 'T', []],
    ['formatting', '# *T* **b** `c` ~~d~~', 'T b c d', ['formatting-removed']],
    ['escapes and entities', '# \\*a\\* &amp; &copy;', '*a* & ©', []],
    [
      'links',
      '# T\n- [a](http://x.y/ö)\n- <http://z>\n- ![pic](p.png)\n- http://w',
      ['T', undefined, 'a (http://x.y/ö)', 'http://z', 'pic (p.png)', 'http://w'],
      ['links-as-text'],
    ],
    [
      'reference links',
      '# T\n- [a][r]\n\n[r]: http://x',
      ['T', '[r]: http://x', '[a][r]'],
      ['moved-to-notes'],
    ],
    [
      'task lists',
      '# T\n- [ ] a\n- [x] *b*',
      ['T', undefined, '[ ] a', '[x] b'],
      ['formatting-removed'],
    ],
    ['HTML in titles', '# a <b onclick="x()">b</b>', 'a <b onclick="x()">b</b>', []],
    [
      'code',
      '# T\n- a\n\n  ```js\n  - x\n    # y\n  ```',
      ['T', undefined, ['a', '```js\n- x\n  # y\n```']],
      ['kept-as-source'],
    ],
    [
      'table',
      '# T\n| a | b |\n|---|---|\n| c | d |',
      ['T', '| a | b |\n|---|---|\n| c | d |'],
      ['kept-as-source'],
    ],
    [
      'HTML block',
      '# T\n<div>\n- x\n</div>\n\n- a',
      ['T', '<div>\n- x\n</div>', 'a'],
      ['kept-as-source'],
    ],
    ['quote', '# T\n> a\n> - b', ['T', 'a\n- b'], []],
    ['quote with other text', '# T\ntext\n\n> a', ['T', 'text\n\n> a'], []],
    [
      'quote or code first in an item',
      '- > q\n- ```\n  c\n  ```',
      ['File', undefined, ['', 'q'], ['', '```\nc\n```']],
      ['kept-as-source', 'no-title'],
    ],
    ['separator', '# T\n- a\n\n---\n\n- b', ['T', undefined, 'a', 'b'], ['separator-removed']],
    [
      'front matter',
      '---\ntags: x\n---\n# T\n- a',
      ['T', '---\ntags: x\n---', 'a'],
      ['kept-as-source'],
    ],
  ])('%s', (_name, source, shape, codes) => {
    const result = decode(source);
    expect(result.shape).toEqual(shape);
    expect(result.codes).toEqual(codes);
  });

  test('warnings name the first line they apply to', () => {
    const { diagnostics } = decode('---\na: b\n---\n# T\n- a\n- *b*\n- *c*');
    expect(diagnostics.map(({ code, line, severity }) => [code, line, severity])).toEqual([
      ['kept-as-source', 1, 'warning'],
      ['formatting-removed', 6, 'warning'],
    ]);
  });

  test('gives new IDs each time', () => {
    const ids = [1, 2].map(() => {
      const result = markdownCodec.decode('# T\n- a');
      return result.ok ? [...result.document.nodes()].map(({ id }) => id) : [];
    });
    expect(new Set(ids.flat()).size).toBe(4);
  });
});

describe('writing', () => {
  test('uses a heading, nested lists and quotes', () => {
    const document = documentOf([
      'Product ideas',
      'About\n\nthis',
      ['Architecture', undefined, ['Core', 'Keep it\n- small', 'Commands'], 'Two\nlines'],
      ['', 'only notes'],
    ]);
    const { text, diagnostics } = encode(document);
    expect(text).toBe(
      `# Product ideas

> About
>
> this

- Architecture
  - Core
    > Keep it
    > - small
    - Commands
  - Two\\
    lines

-
  > only notes
`,
    );
    expect(diagnostics).toEqual([]);
  });

  test('escapes only what needs it', () => {
    const titles = [
      'a_b - c # d',
      '5 < 6 & 7 > 2',
      "it's 100% (ok)!",
      '- *x* [y]',
      '1. one',
      '&amp; <b>',
    ];
    expect(encode(documentOf(['C #', undefined, ...titles])).text.split('\n')).toEqual([
      '# C \\#',
      '',
      '- a_b - c # d',
      '- 5 < 6 & 7 > 2',
      "- it's 100% (ok)!",
      '- \\- \\*x\\* \\[y]',
      '- 1\\. one',
      '- \\&amp; \\<b>',
      '',
    ]);
  });

  test('warns about what is lost', () => {
    const nodes = { r: { id: 'r', title: '', children: [], metadata: { a: 1 } } };
    const document = documentOf('', { rootId: 'r', nodes, presentation: { layout: 'right' } });
    expect(encode(document).diagnostics.map(({ code }) => code)).toEqual([
      'metadata-lost',
      'presentation-lost',
    ]);
  });
});

describe('round trip', () => {
  test('empty ideas everywhere', () => {
    const empty: Shape = ['', undefined, ['', undefined, '', ''], ''];
    const shape: Shape = [
      'T',
      undefined,
      empty,
      ['a', undefined, '', empty],
      ['b', 'n', '', 'c'],
      '',
    ];
    expect(decode(encode(documentOf(shape)).text)).toMatchObject({ shape, codes: [] });
  });

  const TRICKY = [
    '',
    ' ',
    '  a  ',
    '\n',
    'a\n',
    '\na',
    'a\n\nb',
    'a \n b',
    '# a',
    '#',
    'a #',
    'a ##',
    '\\#',
    '\\',
    'a\\',
    '- a',
    '+',
    '* a',
    '1. a',
    '12) b',
    '> a',
    '```',
    '~~~',
    '---',
    '===',
    'a\n---',
    'a|b\n-|-',
    'a|b\n:-|-:',
    '[a]: b',
    '[a](b)',
    '![a](b)',
    '[ ] a',
    '[x] - a',
    '[x]  a',
    '[x]',
    '<b>',
    '<!-- a -->',
    '<http://a>',
    '&amp;',
    '&#10;',
    '&',
    '_a_',
    '__a__',
    'a_b_c',
    '*a*',
    '~~a~~',
    '`a`',
    '``',
    '\t',
    '\ta',
    '\u00a0a\u00a0',
    '    code',
    'a\n    b',
    '<script>\n- a',
    '\u2028',
    '😀 _x_',
    'ä_ö',
    '::',
    '| a |',
    'http://a_b/*c*',
  ];

  test.each(TRICKY)('title %j', (title) => {
    const shape: Shape = [title, undefined, [title, undefined, title], title];
    expect(decode(encode(documentOf(shape)).text)).toMatchObject({ shape, codes: [] });
  });

  test.each([...TRICKY, '\n\n', '```\ncode', 'a\n\n\nb\n', '> a\n> b', '> a\nb', '| a |\n|---|\n'])(
    'notes %j',
    (notes) => {
      const shape: Shape = ['T', notes, ['a', notes, ['b', notes], 'c'], ['', notes]];
      expect(decode(encode(documentOf(shape)).text)).toMatchObject({ shape, codes: [] });
    },
  );

  test('random titles and notes', () => {
    // A small generator with a fixed seed, so that a failure can be repeated.
    let state = 7;
    const random = (limit: number) => {
      state = (state * 48271) % 2147483647;
      return state % limit;
    };
    const pieces = [
      ...'\\`*_[]()<>&~|#+-=:.!"\n\n\n   \tab1é😀',
      '1.',
      '```',
      '&lt;',
      '[x] ',
      '    ',
    ];
    const text = () =>
      Array.from({ length: random(9) }, () => pieces[random(pieces.length)]).join('');
    const idea = (depth: number): Shape => {
      const children = depth > 3 ? [] : Array.from({ length: random(4) }, () => idea(depth + 1));
      const notes = random(3) === 0 ? text() : undefined;
      const title = text();
      return children.length === 0 && notes === undefined ? title : [title, notes, ...children];
    };
    for (let run = 0; run < 1500; run++) {
      const shape = idea(0);
      const source = encode(documentOf(shape)).text;
      expect(decode(source).shape, source).toEqual(shape);
    }
  });

  test('reading a foreign file, writing and reading again keeps all ideas', () => {
    const source =
      '# T\nintro `x`\n\n1. *a*\n\n   ```\n   # c\n   ```\n2. b\n   - [z](y)\n\n## H\n> q\n\nend';
    const first = decode(source).shape;
    expect(decode(encode(documentOf(first)).text).shape).toEqual(first);
  });
});

describe('large and hostile sources', () => {
  test('a list of 1,000 levels survives, a deeper one is refused', () => {
    const chain = (levels: number) => {
      const nodes: Record<string, IdeaNode> = {};
      for (let i = 0; i <= levels; i++) {
        nodes[`n${i}`] = { id: `n${i}`, title: `t${i}`, children: i < levels ? [`n${i + 1}`] : [] };
      }
      return readDocument({ documentId: 'd', rootId: 'n0', nodes }).value as DocumentSnapshot;
    };
    const decoded = markdownCodec.decode(encode(chain(1000)).text);
    expect(decoded.ok && decoded.document.size).toBe(1001);
    const refused = markdownCodec.encode(chain(1001));
    expect([refused.ok, refused.diagnostics[0]?.code]).toEqual([false, 'too-deep']);
  });

  test.each([
    ['quotes', '>'.repeat(100_000)],
    ['items', '- '.repeat(100_000)],
    ['brackets', `- ${'['.repeat(100_000)}`],
    ['emphasis', `- ${'*a_ '.repeat(50_000)}`],
    ['code marks', Array.from({ length: 1500 }, (_, i) => '`'.repeat(i)).join(' ')],
  ])('%s: ends soon with a result or an error', (_name, source) => {
    const start = performance.now();
    const result = markdownCodec.decode(source);
    expect(performance.now() - start).toBeLessThan(3000);
    if (!result.ok) expect(result.diagnostics.length).toBeGreaterThan(0);
  });
});
