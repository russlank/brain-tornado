import { describe, expect, test } from 'vitest';
import { runCommand } from '../../src/core/commands/run-command.ts';
import type { DocumentCommand, ErrorCode, SingleCommand } from '../../src/core/index.ts';
import { DEFAULT_LIMITS, type Limits } from '../../src/core/limits.ts';
import { counterIds, outline, sample, snapshotOf, tree } from './helpers.ts';

const START = 'root(a(a1 a2 a3) b(b1) c)';

function run(command: DocumentCommand, options: { limits?: Limits; createId?: () => string } = {}) {
  const document = snapshotOf(sample());
  const result = runCommand(document, command, {
    limits: DEFAULT_LIMITS,
    createId: counterIds(),
    ...options,
  });
  expect(outline(document)).toBe(START);
  return { document, result };
}

function succeed(command: DocumentCommand) {
  const { document, result } = run(command);
  if (!result.ok) throw new Error(result.error.message);
  return { before: document, ...result };
}

const node = { title: 'New' };

describe('structure', () => {
  test.each<[string, SingleCommand, string]>([
    [
      'add as last child',
      { type: 'add-child', parentId: 'b', node },
      'root(a(a1 a2 a3) b(b1 new1) c)',
    ],
    [
      'add at an index',
      { type: 'add-child', parentId: 'a', index: 1, node },
      'root(a(a1 new1 a2 a3) b(b1) c)',
    ],
    [
      'insert before',
      { type: 'insert-sibling', siblingId: 'a', position: 'before', node },
      'root(new1 a(a1 a2 a3) b(b1) c)',
    ],
    [
      'insert after',
      { type: 'insert-sibling', siblingId: 'c', position: 'after', node },
      'root(a(a1 a2 a3) b(b1) c new1)',
    ],
    ['delete a branch', { type: 'delete-branch', nodeId: 'a' }, 'root(b(b1) c)'],
    [
      'move to the end',
      { type: 'move-branch', nodeId: 'a', parentId: 'c' },
      'root(b(b1) c(a(a1 a2 a3)))',
    ],
    [
      'move to an index',
      { type: 'move-branch', nodeId: 'b', parentId: 'a', index: 0 },
      'root(a(b(b1) a1 a2 a3) c)',
    ],
    [
      'move up a level',
      { type: 'move-branch', nodeId: 'a2', parentId: 'root', index: 1 }, //
      'root(a(a1 a3) a2 b(b1) c)',
    ],
    [
      'reorder first to last',
      { type: 'reorder', nodeId: 'a1', index: 2 },
      'root(a(a2 a3 a1) b(b1) c)',
    ],
    [
      'reorder last to first',
      { type: 'reorder', nodeId: 'a3', index: 0 },
      'root(a(a3 a1 a2) b(b1) c)',
    ],
    [
      'reorder one step down',
      { type: 'reorder', nodeId: 'a1', index: 1 },
      'root(a(a2 a1 a3) b(b1) c)',
    ],
    [
      'move within one parent',
      { type: 'move-branch', nodeId: 'a', parentId: 'root', index: 1 },
      'root(b(b1) a(a1 a2 a3) c)',
    ],
    [
      'move several branches from different parents',
      { type: 'move-branches', nodeIds: ['a3', 'b', 'a1'], parentId: 'root', index: 1 },
      'root(a(a2) a3 b(b1) a1 c)',
    ],
    [
      'move several siblings within their parent',
      { type: 'move-branches', nodeIds: ['a1', 'a3'], parentId: 'a', index: 1 },
      'root(a(a2 a1 a3) b(b1) c)',
    ],
    [
      'duplicate next to the original',
      { type: 'duplicate-branches', nodeIds: ['b'] },
      'root(a(a1 a2 a3) b(b1) new1(new2) c)',
    ],
    [
      'duplicate several branches, each next to its original',
      { type: 'duplicate-branches', nodeIds: ['b', 'a2', 'a1'] },
      'root(a(a1 new4 a2 new3 a3) b(b1) new1(new2) c)',
    ],
    [
      'insert several branches next to each other, in the given order',
      {
        type: 'insert-branches',
        parentId: 'a',
        index: 1,
        branches: {
          rootIds: ['y', 'x'],
          nodes: { ...tree({ x: [] }).nodes, ...tree({ y: ['z'] }).nodes },
        },
      },
      'root(a(a1 new1(new2) new3 a2 a3) b(b1) c)',
    ],
    [
      'insert a branch',
      { type: 'insert-branches', parentId: 'b', index: 0, branches: branches() },
      'root(a(a1 a2 a3) b(new1(new2) b1) c)',
    ],
  ])('%s', (_name, command, expected) => {
    expect(outline(succeed(command).document)).toBe(expected);
  });

  test('moving keeps IDs and content', () => {
    const { before, document } = succeed({ type: 'move-branch', nodeId: 'a', parentId: 'c' });
    for (const id of ['a', 'a1', 'a2', 'a3']) expect(document.get(id)).toBe(before.get(id));
  });

  test('copies get new IDs and keep content', () => {
    const { document, created } = succeed({
      type: 'insert-branches',
      parentId: 'c',
      branches: branches(),
    });
    expect(created).toEqual(['new1']);
    expect(document.get('new1')).toMatchObject({ title: 'a', notes: '', metadata: { x: [1] } });
    expect(document.get('new2')).toMatchObject({ title: 'b', children: [] });
  });
});

function branches() {
  // Uses IDs that already exist in the document.
  return {
    rootIds: ['a'],
    nodes: {
      a: { id: 'a', title: 'a', notes: '', metadata: { x: [1] }, children: ['b'] },
      b: { id: 'b', title: 'b', children: [] },
    },
  };
}

test.each<[string, unknown]>([
  ['no object', [branches()]],
  ['no roots', { ...branches(), rootIds: [] }],
  ['no list of roots', { ...branches(), rootIds: 'a' }],
  ['a root twice', { ...branches(), rootIds: ['a', 'a'] }],
  ['a root that is no ID', { ...branches(), rootIds: ['a', 1] }],
  ['an unknown root', { ...branches(), rootIds: ['a', 'x'] }],
  ['a root below another one', { ...branches(), rootIds: ['a', 'b'] }],
  ['an idea that belongs to no root', { ...branches(), rootIds: ['b'] }],
  ['an idea inside itself', { rootIds: ['a'], nodes: tree({ a: ['a'] }).nodes }],
  ['an unknown field', { ...branches(), rootId: 'a' }],
])('refuses to insert %s', (_, data) => {
  const command = { type: 'insert-branches', parentId: 'a', branches: data };
  expect(run(command as DocumentCommand).result).toMatchObject({
    ok: false,
    error: { code: 'invalid-document' },
  });
});

describe('updates', () => {
  const update = (changes: object): DocumentCommand => ({
    type: 'batch',
    commands: [
      { type: 'update-node', nodeId: 'c', changes: { notes: 'old', metadata: { x: 1 } } },
      { type: 'update-node', nodeId: 'c', changes },
    ],
  });

  test('change only the given fields', () => {
    expect(succeed(update({ title: 'T' })).document.get('c')).toEqual({
      id: 'c',
      title: 'T',
      notes: 'old',
      metadata: { x: 1 },
      children: [],
    });
  });

  test('distinguish empty from absent', () => {
    expect(succeed(update({ notes: '' })).document.get('c')).toHaveProperty('notes', '');
    expect(succeed(update({ notes: null })).document.get('c')).not.toHaveProperty('notes');
    expect(succeed(update({ metadata: null })).document.get('c')).not.toHaveProperty('metadata');
  });

  test('copy metadata', () => {
    const metadata = { tags: ['x'] };
    const { document } = succeed({ type: 'update-node', nodeId: 'c', changes: { metadata } });
    metadata.tags.push('y');
    expect(document.get('c')?.metadata).toEqual({ tags: ['x'] });
  });
});

describe('rejections', () => {
  test.each<[ErrorCode, unknown]>([
    ['unknown-node', { type: 'add-child', parentId: 'x', node }],
    ['unknown-node', { type: 'insert-sibling', siblingId: 'x', position: 'after', node }],
    ['unknown-node', { type: 'update-node', nodeId: 'x', changes: {} }],
    ['unknown-node', { type: 'delete-branch', nodeId: 'x' }],
    ['unknown-node', { type: 'move-branch', nodeId: 'x', parentId: 'a' }],
    ['unknown-node', { type: 'move-branch', nodeId: 'a', parentId: 'x' }],
    ['unknown-node', { type: 'reorder', nodeId: 'x', index: 0 }],
    ['unknown-node', { type: 'duplicate-branches', nodeIds: ['x'] }],
    ['unknown-node', { type: 'insert-branches', parentId: 'x', branches: branches() }],
    ['root-operation', { type: 'insert-sibling', siblingId: 'root', position: 'after', node }],
    ['root-operation', { type: 'delete-branch', nodeId: 'root' }],
    ['root-operation', { type: 'move-branch', nodeId: 'root', parentId: 'a' }],
    ['root-operation', { type: 'reorder', nodeId: 'root', index: 0 }],
    ['root-operation', { type: 'duplicate-branches', nodeIds: ['root'] }],
    ['move-into-own-branch', { type: 'move-branch', nodeId: 'a', parentId: 'a' }],
    ['move-into-own-branch', { type: 'move-branch', nodeId: 'a', parentId: 'a2' }],
    ['root-operation', { type: 'move-branches', nodeIds: ['a', 'root'], parentId: 'b' }],
    ['move-into-own-branch', { type: 'move-branches', nodeIds: ['b', 'a'], parentId: 'a1' }],
    ['invalid-command', { type: 'move-branches', nodeIds: ['a1', 'a'], parentId: 'b' }],
    ['invalid-command', { type: 'move-branches', nodeIds: ['a1', 'a1'], parentId: 'b' }],
    ['invalid-command', { type: 'move-branches', nodeIds: 'a', parentId: 'b' }],
    [
      'index-out-of-range',
      { type: 'move-branches', nodeIds: ['a1', 'a2'], parentId: 'a', index: 2 },
    ],
    ['index-out-of-range', { type: 'add-child', parentId: 'a', index: 4, node }],
    ['index-out-of-range', { type: 'add-child', parentId: 'a', index: -1, node }],
    ['index-out-of-range', { type: 'add-child', parentId: 'a', index: 0.5, node }],
    ['index-out-of-range', { type: 'reorder', nodeId: 'a1', index: 3 }],
    ['index-out-of-range', { type: 'move-branch', nodeId: 'a1', parentId: 'b', index: 2 }],
    ['duplicate-id', { type: 'add-child', parentId: 'a', node: { id: 'b', title: '' } }],
    ['invalid-content', { type: 'add-child', parentId: 'a', node: { id: '', title: '' } }],
    ['invalid-content', { type: 'add-child', parentId: 'a', node: { id: '__proto__', title: '' } }],
    ['invalid-content', { type: 'add-child', parentId: 'a', node: {} }],
    ['invalid-content', { type: 'update-node', nodeId: 'a', changes: { title: null } }],
    ['invalid-content', { type: 'update-node', nodeId: 'a', changes: { metadata: [] } }],
    ['invalid-content', { type: 'update-node', nodeId: 'a', changes: { metadata: 0 } }],
    ['unknown-node', { type: 'duplicate-branches', nodeIds: ['a', 'x'] }],
    ['invalid-command', { type: 'duplicate-branches', nodeIds: ['a', 'a1'] }],
    ['invalid-command', { type: 'duplicate-branches', nodeIds: ['a', 'a'] }],
    ['invalid-command', { type: 'duplicate-branches' }],
    ['invalid-command', { type: 'update-node', nodeId: 'a', changes: { children: [] } }],
    ['invalid-command', { type: 'update-node', nodeId: 'a' }],
    ['invalid-command', { type: 'add-child', parentId: 'a' }],
    ['invalid-command', { type: 'insert-sibling', siblingId: 'a', node }],
    ['invalid-command', { type: 'reorder', nodeId: 'a1' }],
    ['invalid-command', { type: 'batch' }],
    ['invalid-command', { type: 'batch', commands: [{ type: 'batch', commands: [] }] }],
    ['invalid-command', { type: 'explode' }],
    ['invalid-command', null],
  ])('%s: %j', (code, command) => {
    expect(run(command as DocumentCommand).result).toMatchObject({ ok: false, error: { code } });
  });

  test('limits', () => {
    const limits = { ...DEFAULT_LIMITS, nodes: 8, titleLength: 3 };
    const codeOf = (command: DocumentCommand) => {
      const { result } = run(command, { limits });
      return result.ok ? 'ok' : result.error.code;
    };
    const add: SingleCommand = { type: 'add-child', parentId: 'a', node: { title: '123' } };
    // The sample has 8 nodes, so any addition is one too many.
    expect(codeOf(add)).toBe('limit-exceeded');
    expect(codeOf({ type: 'duplicate-branches', nodeIds: ['b'] })).toBe('limit-exceeded');
    expect(codeOf({ type: 'batch', commands: [{ type: 'delete-branch', nodeId: 'c' }, add] })).toBe(
      'ok',
    );
    expect(codeOf({ type: 'update-node', nodeId: 'a', changes: { title: '1234' } })).toBe(
      'limit-exceeded',
    );
  });

  test('an ID generator that keeps colliding', () => {
    const { result } = run({ type: 'add-child', parentId: 'a', node }, { createId: () => 'b' });
    expect(result).toMatchObject({ ok: false, error: { code: 'id-generation-failed' } });
  });

  test('a single collision is retried', () => {
    const ids = ['b', 'fresh'];
    const { result } = run(
      { type: 'add-child', parentId: 'a', node },
      { createId: () => ids.shift() as string },
    );
    expect(result).toMatchObject({ ok: true, created: ['fresh'] });
  });
});

test('a copied branch never gets the same new ID twice', () => {
  const ids = ['x', 'x', 'y'];
  const { result } = run(
    { type: 'duplicate-branches', nodeIds: ['b'] },
    { createId: () => ids.shift() as string },
  );
  expect(result.ok && outline(result.document)).toBe('root(a(a1 a2 a3) b(b1) x(y) c)');
});

describe('batches', () => {
  test('later commands see earlier ones', () => {
    const { document, created } = succeed({
      type: 'batch',
      commands: [
        { type: 'add-child', parentId: 'c', node: { id: 'x', title: 'X' } },
        { type: 'add-child', parentId: 'x', node: { id: 'y', title: 'Y' } },
        { type: 'move-branch', nodeId: 'a', parentId: 'y' },
        { type: 'delete-branch', nodeId: 'a2' },
      ],
    });
    expect(outline(document)).toBe('root(b(b1) c(x(y(a(a1 a3)))))');
    expect(created).toEqual(['x', 'y']);
  });

  test.each([0, 1, 2])('a failure at step %i rejects everything', (step) => {
    const commands: SingleCommand[] = [
      { type: 'delete-branch', nodeId: 'a' },
      { type: 'update-node', nodeId: 'c', changes: { title: 'T' } },
    ];
    commands.splice(step, 0, { type: 'delete-branch', nodeId: 'x' });
    expect(run({ type: 'batch', commands }).result).toMatchObject({
      ok: false,
      error: { code: 'unknown-node', nodeId: 'x', step },
    });
  });
});

describe('no effect', () => {
  test.each<[string, DocumentCommand]>([
    ['an empty batch', { type: 'batch', commands: [] }],
    ['an equal title', { type: 'update-node', nodeId: 'a', changes: { title: 'a' } }],
    ['removing absent notes', { type: 'update-node', nodeId: 'a', changes: { notes: null } }],
    ['the same position', { type: 'reorder', nodeId: 'a2', index: 1 }],
    [
      'moves that cancel out',
      {
        type: 'batch',
        commands: [
          { type: 'move-branch', nodeId: 'a', parentId: 'c' },
          { type: 'move-branch', nodeId: 'a', parentId: 'root', index: 0 },
        ],
      },
    ],
    [
      'adding and deleting',
      {
        type: 'batch',
        commands: [
          { type: 'add-child', parentId: 'c', node: { id: 'x', title: '' } },
          { type: 'delete-branch', nodeId: 'x' },
        ],
      },
    ],
  ])('%s', (_name, command) => {
    const { before, document, changes, created } = succeed(command);
    expect(document).toBe(before);
    expect(changes).toEqual([]);
    expect(created).toEqual([]);
  });
});
