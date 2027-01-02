import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { DocumentFiles } from '../../mcp/document-files.ts';
import { toolsFor } from '../../mcp/tools.ts';
import { jsonCodec, type DocumentData, type IdeaNode } from '../../src/headless.ts';
import { outline, sample, snapshotOf, tree } from '../core/helpers.ts';

const FILE = 'plan.braintornado';
let home = '';
let folder = '';

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'mcp-'));
  folder = join(home, 'open');
  mkdirSync(folder);
  write(sample());
});
afterEach(() => rmSync(home, { recursive: true }));

const path = (name = FILE) => join(folder, name);
const read = () => readFileSync(path(), 'utf8');

function write(data: DocumentData): void {
  const result = jsonCodec.encode(snapshotOf(data));
  if (result.ok) writeFileSync(path(), result.text);
}

function saved() {
  const result = jsonCodec.decode(read());
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.document;
}

/** The saved tree by titles, because new ideas get random IDs. */
function titles(): string {
  const document = saved();
  return outline(document).replace(/\w+/g, (id) => document.get(id)?.title ?? id);
}

function use(name: string, input: object, file = FILE): string {
  const tools = toolsFor(new DocumentFiles([folder]));
  const tool = tools.find(({ description }) => description.name === name);
  if (!tool) throw new Error(`No tool ${name}`);
  return tool.run({ file, ...input });
}

const change = (...changes: object[]) => use('change_ideas', { changes });

describe('reading', () => {
  test('shows the tree with ids, or a part of it', () => {
    expect(use('read_ideas', { depth: 1 })).toBe(
      [
        '- "root" (id: root)',
        '  - "a" (id: a, children not shown: 3)',
        '  - "b" (id: b, children not shown: 1)',
        '  - "c" (id: c)',
      ].join('\n'),
    );
    expect(use('read_ideas', { id: 'b' })).toBe('- "b" (id: b)\n  - "b1" (id: b1)');
    expect(() => use('read_ideas', { id: 'x' })).toThrow('no idea with the id x');
  });

  test('shows notes on request, and references', () => {
    const { nodes, ...rest } = tree({ root: ['a', 'b'] });
    const a = { id: 'a', title: 'two\nlines', notes: 'Why', children: [] };
    const references = [{ toId: 'b', arrows: 'end', label: 'needs' } as const];
    write({ ...rest, nodes: { ...nodes, a: { ...a, references } } });
    expect(use('read_ideas', { id: 'a' })).toBe(
      '- "two\\nlines" (id: a, has notes, refers to: b "needs")',
    );
    expect(use('read_ideas', { id: 'a', notes: true })).toContain('notes: "Why"');
  });

  test('tells which way references lead, also those from outside of the answer', () => {
    const { nodes, ...rest } = sample();
    const a1 = {
      ...(nodes['a1'] as IdeaNode),
      references: [
        { toId: 'b', arrows: 'end', label: 'needs' },
        { toId: 'c', arrows: 'none' },
        { toId: 'a2', arrows: 'both' },
      ] as const,
    };
    write({ ...rest, nodes: { ...nodes, a1 } });
    expect(use('read_ideas', { id: 'a1' })).toBe(
      '- "a1" (id: a1, refers to: b "needs", linked with: c, linked both ways with: a2)',
    );
    expect(use('read_ideas', { id: 'b', depth: 0 })).toContain('referred to by: a1 "needs"');
    expect(use('read_ideas', { id: 'c' })).toContain('linked with: a1');
    expect(use('read_ideas', {})).not.toContain('referred to by');
  });

  test('leaves out the lowest levels of a very large tree, and no branch', () => {
    const list = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => `${prefix}.${i}`);
    const parts = list('part', 10);
    const groups = parts.flatMap((part) => list(part, 10));
    const all = Object.fromEntries([...parts, ...groups].map((id) => [id, list(id, 10)]));
    write(tree({ root: parts, ...all }));
    const lines = use('read_ideas', {}).split('\n');
    expect(lines).toHaveLength(1 + 10 + 100 + 1);
    for (const part of parts) expect(lines.join()).toContain(`"${part}"`);
    expect(lines[2]).toBe('    - "part.0.0" (id: part.0.0, children not shown: 10)');
    expect(lines.at(-1)).toMatch(/^1000 more ideas do not fit .* by its id, or with a filter\.$/);
  });

  test('begins a list that is too long, and always shows the top', () => {
    write(tree({ root: Array.from({ length: 2000 }, (_, i) => `number-${i}`) }));
    const lines = use('read_ideas', {}).split('\n');
    expect(lines.length).toBeGreaterThan(500);
    expect(lines.at(-1)).toContain(`${2001 - (lines.length - 1)} more ideas`);
    const { nodes, ...rest } = sample();
    const notes = 'x'.repeat(50_000);
    write({ ...rest, nodes: { ...nodes, a: { ...(nodes['a'] as IdeaNode), notes } } });
    const answer = use('read_ideas', { id: 'a', notes: true });
    expect(answer).toContain(notes);
    expect(answer).toContain('3 more ideas do not fit');
    expect(answer).toContain('without notes');
    expect(use('read_ideas', { notes: true })).toContain('- "root" (id: root, children not shown');
  });

  test('says when matches are deeper than asked for', () => {
    expect(use('read_ideas', { filter: 'a', depth: 1 })).toBe(
      '- "root" (id: root, children not shown: 2)\n' +
        '  - "a" (id: a, children not shown: 3)\n3 more matches are deeper.',
    );
    expect(use('read_ideas', { depth: 1 })).not.toContain('deeper');
  });

  test('shows only as much of the ids as needed, and understands that', () => {
    const ids = ['abcdefgh1', 'abcdefgh2', 'abcdefg', 'vwxyz123', 'short', 'short1', 'a\n- "b"'];
    write(tree({ root: ids }));
    const answer = use('read_ideas', {});
    const shown = [...answer.matchAll(/^ {2}.*\(id: (.*)\)$/gm)].map(([, id]) => id);
    expect(shown).toEqual([
      'abcdefgh1',
      'abcdefgh2',
      'abcdefg',
      'vwxyz',
      'short',
      'short1',
      String.raw`"a\n- \""`,
    ]);
    expect(use('read_ideas', { id: 'vwxyz' })).toBe('- "vwxyz123" (id: vwxyz)');
    expect(use('read_ideas', { id: 'vwxyz123' })).toBe('- "vwxyz123" (id: vwxyz)');
    expect(use('read_ideas', { id: 'short' })).toBe('- "short" (id: short)');
    expect(() => use('read_ideas', { id: 'abcde' })).toThrow('Several ids begin with abcde');
    expect(() => use('read_ideas', { id: 'vwxy' })).toThrow('no idea with the id vwxy');
    expect(() => use('read_ideas', { id: '' })).toThrow('no idea');
  });

  test('finds ideas and shows where they are', () => {
    expect(use('find_ideas', { text: 'A2' })).toBe('- "root" > "a" > "a2" (id: a2)');
    expect(use('find_ideas', { text: 'zzz' })).toBe('Nothing was found.');
  });

  test('searches and filters by tags, words and expressions', () => {
    const { nodes, ...rest } = sample();
    const a1 = { id: 'a1', title: 'Seeds #food', children: [] };
    const b1 = { id: 'b1', title: 'Water', notes: '#food #later', children: [] };
    write({ ...rest, nodes: { ...nodes, a1, b1 } });
    expect(use('find_ideas', { text: '#food' }).split('\n')).toHaveLength(2);
    expect(use('find_ideas', { text: '#food', notes: false })).toContain('(id: a1)');
    expect(use('find_ideas', { text: '#food -#later' })).not.toContain('b1');
    expect(use('read_ideas', { filter: '#food /^s/' })).toBe(
      [
        '- "root" (id: root, children not shown: 2)',
        '  - "a" (id: a, children not shown: 2)',
        '    - "Seeds #food" (id: a1)',
      ].join('\n'),
    );
    expect(use('read_ideas', { id: 'b', filter: '#food' })).toBe(
      '- "b" (id: b)\n  - "Water" (id: b1, has notes)',
    );
    expect(use('read_ideas', { id: 'c', filter: '#food' })).toBe('Nothing was found.');
    expect(() => use('read_ideas', { filter: '/(/' })).toThrow('between / and /');
  });
});

describe('editing', () => {
  test('adds a nested list with notes at a position', () => {
    const ideas = '- New\n  > Why\n  - Below\n- Second';
    const answer = use('add_ideas', { parent_id: 'root', ideas, index: 1 });
    expect(titles()).toBe('root(a(a1 a2 a3) New(Below) Second b(b1) c)');
    const added = saved().childrenOf('root')[1];
    expect(added?.notes).toBe('Why');
    const shortId = added?.id.slice(0, 5);
    expect(answer).toMatch(/^Added 3 ideas:\n/);
    expect(answer).toContain(`- "New" (id: ${shortId}, has notes)\n  - "Below"`);
  });

  test('adds a heading with its list as one branch', () => {
    use('add_ideas', { parent_id: 'c', ideas: '# Top\n\n- One\n- Two' });
    expect(titles()).toBe('root(a(a1 a2 a3) b(b1) c(Top(One Two)))');
  });

  test.each(['Just text', '', 'Before\n\n- A'])('refuses ideas that are no list: %j', (ideas) => {
    const before = read();
    expect(() => use('add_ideas', { parent_id: 'c', ideas })).toThrow('Markdown list');
    expect(read()).toBe(before);
  });

  test('gives a short answer after adding a lot', () => {
    const group = (i: number) => `- Group ${i}\n${'  - Idea\n'.repeat(20)}`;
    const ideas = Array.from({ length: 5 }, (_, i) => group(i)).join('');
    const lines = use('add_ideas', { parent_id: 'c', ideas }).split('\n');
    expect(lines).toHaveLength(7);
    expect(lines[0]).toBe('Added 105 ideas:');
    expect(lines[5]).toMatch(/^- "Group 4" \(id: \w{5,}, children not shown: 20\)$/);
    expect(lines[6]).toBe('100 more ideas were added and are not shown.');
    const long = use('add_ideas', { parent_id: 'c', ideas: '- One\n'.repeat(300) });
    expect(long.length).toBeLessThan(2_000);
  });

  test('changes titles and notes of one or several ideas', () => {
    expect(change({ id: 'a1', title: 'First', notes: 'Text' })).toBe(
      'Changed: "root" > "a" > "First"',
    );
    expect(saved().get('a1')).toMatchObject({ title: 'First', notes: 'Text' });
    expect(change({ id: 'a1', notes: '' }, { id: 'b', title: 'B' })).toBe('Changed 2 ideas.');
    expect(saved().get('a1')).toEqual({ id: 'a1', title: 'First', children: [] });
    expect(() => change({ id: 'a1' })).toThrow('nothing to change for the id a1');
  });

  test('adds to notes without losing any', () => {
    const notes = () => saved().get('a1')?.notes;
    change({ id: 'a1', add_to_notes: 'One' });
    expect(notes()).toBe('One');
    change({ id: 'a1', add_to_notes: 'Two' }, { id: 'a1', add_to_notes: '- Three' });
    expect(notes()).toBe('One\n\nTwo\n\n- Three');
    expect(change({ id: 'a1', add_to_notes: ' ' })).toBe('It was like this already.');
    expect(() => change({ id: 'a1', notes: 'New', add_to_notes: 'More' })).toThrow('either');
    expect(notes()).toBe('One\n\nTwo\n\n- Three');
  });

  test('moves several ideas in their order, and within their parent', () => {
    change({ id: 'b', parent_id: 'a', index: 0 }, { id: 'a3', index: 1 });
    expect(titles()).toBe('root(a(b(b1) a3 a1 a2) c)');
    change({ id: 'a1', parent_id: 'c', title: 'x' }, { id: 'a2', parent_id: 'c' });
    expect(titles()).toBe('root(a(b(b1) a3) c(x a2))');
    // Possible only because the first change is done when the second one begins.
    change({ id: 'b', parent_id: 'root' }, { id: 'a', parent_id: 'b' });
    expect(titles()).toBe('root(c(x a2) b(b1 a(a3)))');
  });

  test('does all changes or none, and names the one that does not fit', () => {
    const before = read();
    const message = 'Entry 2 of 3 does not fit, so nothing was changed: There is no idea';
    expect(() =>
      change({ id: 'a', title: 'A' }, { id: 'x', title: 'X' }, { id: 'b', title: 'B' }),
    ).toThrow(message);
    expect(() => change({ id: 'b', title: 'B' }, { id: 'a', parent_id: 'a1' })).toThrow('Entry 2');
    expect(read()).toBe(before);
  });

  test('deletes ideas, also when one is below another', () => {
    expect(use('delete_ideas', { ids: ['a1', 'c', 'a', 'c'] })).toBe(
      'Deleted: "root" > "a". Ideas below it: 3\nDeleted: "root" > "c". Ideas below it: 0',
    );
    expect(titles()).toBe('root(b(b1))');
    const before = read();
    expect(() => use('delete_ideas', { ids: ['b', 'x'] })).toThrow('no idea with the id x');
    expect(read()).toBe(before);
  });

  test('connects ideas, changes what is there, and disconnects', () => {
    const connect = (...references: object[]) => use('connect_ideas', { references });
    const between = (a: string, b: string) => saved().referenceBetween(a, b);
    expect(
      connect({ from_id: 'a', to_id: 'b' }, { from_id: 'c', to_id: 'b1', arrows: 'both' }),
    ).toBe('Connected 2 pairs.');
    expect(between('a', 'b')).toEqual({ fromId: 'a', toId: 'b', arrows: 'end' });
    // What is not named stays.
    connect({ from_id: 'c', to_id: 'b1', label: 'like' });
    expect(between('c', 'b1')).toMatchObject({ arrows: 'both', label: 'like' });
    connect({ from_id: 'b', to_id: 'a' });
    expect(between('a', 'b')).toEqual({ fromId: 'b', toId: 'a', arrows: 'end' });
    expect(connect({ from_id: 'b', to_id: 'a' })).toBe('It was like this already.');
    connect({ from_id: 'c', to_id: 'b1', label: '' });
    expect(between('c', 'b1')?.label).toBeUndefined();
    expect(() => connect({ from_id: 'a', to_id: 'a' })).toThrow('itself');
    expect(() => connect({ from_id: 'a', to_id: 'b', arrows: 'start' })).toThrow(
      '"references[0].arrows" must be one of: none, end, both',
    );

    const references = [{ from_id: 'a', to_id: 'b' }];
    expect(use('disconnect_ideas', { references })).toBe('Disconnected 1 pair.');
    expect(between('a', 'b')).toBeUndefined();
    expect(() => use('disconnect_ideas', { references })).toThrow('no reference between a and b');
  });

  test('leaves the file alone when nothing changes or something is wrong', () => {
    // Written differently than the program would do it.
    writeFileSync(path(), JSON.stringify(JSON.parse(read())));
    const before = read();
    change({ id: 'a1', title: 'a1' }, { id: 'b1', parent_id: 'b' });
    expect(() => change({ id: 'a', parent_id: 'a1' })).toThrow();
    expect(() => use('delete_ideas', { ids: ['root'] })).toThrow();
    expect(read()).toBe(before);
  });
});

describe('files', () => {
  test('fills an empty file', () => {
    writeFileSync(path('new.braintornado'), '');
    expect(use('read_ideas', {}, 'new.braintornado')).toBe('- "new" (id: root)');
    use('add_ideas', { parent_id: 'root', ideas: '- One' }, 'new.braintornado');
    expect(use('read_ideas', {}, 'new.braintornado')).toMatch(/^- "new" .*\n {2}- "One"/);
  });

  test('keeps line breaks of Windows, the rights, and leaves nothing behind', () => {
    writeFileSync(path(), read().replaceAll('\n', '\r\n'));
    chmodSync(path(), 0o640);
    use('delete_ideas', { ids: ['a'] });
    expect(read()).not.toMatch(/[^\r]\n/);
    expect(statSync(path()).mode & 0o777).toBe(0o640);
    expect(readdirSync(folder)).toEqual([FILE]);
  });

  test('does not touch a damaged file', () => {
    writeFileSync(path(), '{ "a": 1');
    expect(() => use('delete_ideas', { ids: ['a'] })).toThrow('damaged');
    expect(read()).toBe('{ "a": 1');
  });

  test('stays inside of the folders', () => {
    writeFileSync(join(home, FILE), read());
    symlinkSync(join(home, FILE), path('link.braintornado'));
    writeFileSync(path('other.json'), read());
    for (const file of [`../${FILE}`, join(home, FILE), 'link.braintornado']) {
      expect(() => use('read_ideas', {}, file)).toThrow('outside');
    }
    expect(() => use('read_ideas', {}, 'other.json')).toThrow('does not end in');
    expect(() => use('read_ideas', {}, 'none.braintornado')).toThrow('There is no file');
    expect(use('read_ideas', { id: 'c' }, path())).toBe('- "c" (id: c)');
  });
});

test.each([
  [{}, '"text" is missing'],
  [{ text: 1 }, '"text" must be of the type string'],
  [{ text: 'a', more: 1 }, 'no argument "more"'],
])('checks its arguments: %j', (input, message) => {
  expect(() => use('find_ideas', input)).toThrow(message);
});

test('checks the limits of numbers', () => {
  expect(() => use('read_ideas', { depth: -1 })).toThrow('at least 0');
  expect(() => use('read_ideas', { depth: 1.5 })).toThrow('at least 0');
});

test('checks lists and what is in them', () => {
  for (const changes of ['a', {}, []]) {
    expect(() => use('change_ideas', { changes })).toThrow('"changes" must be a list with entries');
  }
  expect(() => change({ id: 'a', title: 'A' }, { title: 'B' })).toThrow(
    '"changes[1].id" is missing',
  );
  expect(() => change({ id: 'a', name: 'A' })).toThrow('no argument "changes[0].name"');
  expect(() => use('change_ideas', { changes: ['a'] })).toThrow('"changes[0]" must be of the type');
  expect(() => use('delete_ideas', { ids: [1] })).toThrow('"ids[0]" must be of the type string');
});

test('describes its lists to the assistant, and does not say too much', () => {
  const tools = toolsFor(new DocumentFiles([folder])).map(({ description }) => description);
  expect(tools.find(({ name }) => name === 'disconnect_ideas')?.inputSchema).toEqual({
    type: 'object',
    properties: {
      file: { type: 'string', description: expect.any(String) as string },
      references: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          properties: {
            from_id: { type: 'string' },
            to_id: { type: 'string' },
          },
          required: ['from_id', 'to_id'],
          additionalProperties: false,
        },
      },
    },
    required: ['file', 'references'],
    additionalProperties: false,
  });
  // Every conversation begins with reading this.
  expect(JSON.stringify(tools).length).toBeLessThan(5_500);
});
