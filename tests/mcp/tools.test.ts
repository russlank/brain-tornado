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
import { jsonCodec, type DocumentData } from '../../src/headless.ts';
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

  test('cuts off a very large tree', () => {
    write(tree({ root: Array.from({ length: 600 }, (_, i) => `n${i}`) }));
    const lines = use('read_ideas', {}).split('\n');
    expect(lines).toHaveLength(501);
    expect(lines.at(-1)).toContain('101 more ideas');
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
    expect(answer).toContain(`- "New" (id: ${added?.id}, has notes)`);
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

  test('changes title and notes', () => {
    use('change_idea', { id: 'a1', title: 'First', notes: 'Text' });
    expect(saved().get('a1')).toMatchObject({ title: 'First', notes: 'Text' });
    use('change_idea', { id: 'a1', notes: '' });
    expect(saved().get('a1')).toEqual({ id: 'a1', title: 'First', children: [] });
    expect(() => use('change_idea', { id: 'a1' })).toThrow('Give a title or notes');
  });

  test('moves and deletes', () => {
    expect(use('move_idea', { id: 'b', parent_id: 'a', index: 0 })).toBe(
      'Moved: "root" > "a" > "b"',
    );
    expect(titles()).toBe('root(a(b(b1) a1 a2 a3) c)');
    expect(use('delete_idea', { id: 'a' })).toBe('Deleted: "root" > "a". Ideas below it: 5');
    expect(titles()).toBe('root(c)');
  });

  test('leaves the file alone when nothing changes or something is wrong', () => {
    // Written differently than the program would do it.
    writeFileSync(path(), JSON.stringify(JSON.parse(read())));
    const before = read();
    use('change_idea', { id: 'a1', title: 'a1' });
    expect(() => use('move_idea', { id: 'a', parent_id: 'a1' })).toThrow();
    expect(() => use('delete_idea', { id: 'root' })).toThrow();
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
    use('delete_idea', { id: 'a' });
    expect(read()).not.toMatch(/[^\r]\n/);
    expect(statSync(path()).mode & 0o777).toBe(0o640);
    expect(readdirSync(folder)).toEqual([FILE]);
  });

  test('does not touch a damaged file', () => {
    writeFileSync(path(), '{ "a": 1');
    expect(() => use('delete_idea', { id: 'a' })).toThrow('damaged');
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
