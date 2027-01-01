import { describe, expect, test } from 'vitest';
import {
  createSession,
  type DocumentCommand,
  type DocumentData,
  type DocumentEvent,
  type DocumentSession,
  type NodeChange,
} from '../../src/core/index.ts';
import { openSession as open, outline, sample } from './helpers.ts';

// Sessions of the same document in different programs, for example a server and its clients. They
// share no objects: everything between them passes through JSON.

const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const rename = (nodeId: string, title: string): DocumentCommand => ({
  type: 'update-node',
  nodeId,
  changes: { title },
});
const add = (parentId: string, id: string): DocumentCommand => ({
  type: 'add-child',
  parentId,
  node: { id, title: id },
});
/** What a program would send about the next edit in a session. */
function changesOf(session: DocumentSession, command: DocumentCommand): readonly NodeChange[] {
  let changes: readonly NodeChange[] = [];
  const unsubscribe = session.subscribe((event) => {
    if (event.type !== 'load') changes = sent(event.changes);
  });
  expect(session.execute(command)).toMatchObject({ ok: true });
  unsubscribe();
  return changes;
}
const receive = (session: DocumentSession, changes: unknown, expectedRevision?: number) =>
  session.execute(
    { type: 'apply-changes', changes: changes as readonly NodeChange[] },
    { origin: 'remote', ...(expectedRevision !== undefined && { expectedRevision }) },
  );

const reversed = (changes: readonly NodeChange[]): NodeChange[] =>
  changes.map(({ nodeId, before, after }) => ({ nodeId, before: after, after: before }));

describe('changes from another session', () => {
  test.each<[string, DocumentCommand, string[]]>([
    ['add', add('c', 'n'), ['n']],
    ['add a branch', { type: 'batch', commands: [add('c', 'n'), add('n', 'n2')] as never }, ['n']],
    ['rename', rename('a', 'A'), []],
    ['delete', { type: 'delete-branch', nodeId: 'a' }, []],
    ['move', { type: 'move-branch', nodeId: 'a', parentId: 'b', index: 0 }, []],
    ['connect', { type: 'set-reference', fromId: 'a', toId: 'b', arrows: 'end', label: 'x' }, []],
  ])('have the same result: %s', (_name, command, created) => {
    const there = open();
    const here = open();
    const before = here.document.toData();
    const result = receive(here, changesOf(there, command));
    expect(result).toEqual({ ok: true, changed: true, revision: 1, created });
    expect(here.document.toData()).toStrictEqual(there.document.toData());
    here.undo();
    expect(here.document.toData()).toStrictEqual(before);
  });

  test('send an event with their origin', () => {
    const here = open();
    const events: DocumentEvent[] = [];
    here.subscribe((event) => events.push(event));
    receive(here, changesOf(open(), rename('a', 'A')));
    expect(events).toMatchObject([{ type: 'edit', origin: 'remote', changes: [{ nodeId: 'a' }] }]);
  });

  test('are combined when they concern different ideas', () => {
    const server = open();
    const first = changesOf(open(), rename('a', 'A'));
    const second = changesOf(open(), add('c', 'n'));
    expect(receive(server, first).ok).toBe(true);
    expect(receive(server, second).ok).toBe(true);
    expect(server.document.get('a')?.title).toBe('A');
    expect(outline(server.document)).toBe('root(a(a1 a2 a3) b(b1) c(n))');
  });

  test('never replace another change of the same idea', () => {
    const server = open();
    const first = changesOf(open(), rename('a', 'first'));
    const second = changesOf(open(), {
      type: 'batch',
      commands: [rename('b', 'B'), rename('a', 'second')] as never,
    });
    receive(server, first);
    const { document, revision } = server;
    expect(receive(server, second)).toMatchObject({
      ok: false,
      error: { code: 'revision-conflict', nodeId: 'a' },
    });
    expect([server.document, server.revision]).toEqual([document, revision]);
  });

  test('that fit idea by idea must also fit together', () => {
    const server = open();
    const intoB = changesOf(open(), { type: 'move-branch', nodeId: 'a', parentId: 'b' });
    const intoA = changesOf(open(), { type: 'move-branch', nodeId: 'b', parentId: 'a' });
    receive(server, intoB);
    expect(receive(server, intoA).ok).toBe(false);
    // Only the half of a move, which would leave an idea without a parent.
    const half = changesOf(server, { type: 'delete-branch', nodeId: 'c' }).slice(0, 1);
    server.undo();
    expect(receive(server, half)).toMatchObject({ ok: false, error: { code: 'invalid-document' } });
  });

  test('that change nothing make no revision', () => {
    const here = open();
    const node = here.document.get('a');
    const result = receive(here, [{ nodeId: 'a', before: node, after: sent(node) }]);
    expect(result).toEqual({ ok: true, changed: false, revision: 0, created: [] });
    expect(receive(here, [])).toMatchObject({ ok: true, changed: false });
  });

  const a = sample().nodes['a'];
  const c = sample().nodes['c'];
  test.each<[string, unknown, string]>([
    ['no list', undefined, 'invalid-command'],
    ['no object', [null], 'invalid-command'],
    ['no ID', [{ after: a }], 'invalid-command'],
    ['an unknown field', [{ nodeId: 'a', before: a, after: a, x: 1 }], 'invalid-command'],
    [
      'the same idea twice',
      [
        { nodeId: 'a', before: a, after: a },
        { nodeId: 'a', before: a, after: a },
      ],
      'invalid-command',
    ],
    ['null for a missing side', [{ nodeId: 'a', before: a, after: null }], 'invalid-document'],
    ['another ID inside', [{ nodeId: 'a', before: a, after: c }], 'invalid-document'],
    ['a wrong title', [{ nodeId: 'c', before: c, after: { ...c, title: 1 } }], 'invalid-document'],
    [
      'an unknown child',
      [{ nodeId: 'c', before: c, after: { ...c, children: ['x'] } }],
      'invalid-document',
    ],
    ['a cycle', [{ nodeId: 'c', before: c, after: { ...c, children: ['c'] } }], 'invalid-document'],
    [
      'an orphan',
      [{ nodeId: 'x', after: { id: 'x', title: '', children: [] } }],
      'invalid-document',
    ],
    ['no root', [{ nodeId: 'root', before: sample().nodes['root'] }], 'invalid-document'],
    [
      'a reserved ID',
      [{ nodeId: '__proto__', after: { id: '__proto__', title: '', children: [] } }],
      'invalid-document',
    ],
  ])('are refused with %s', (_name, changes, code) => {
    const session = open();
    const { document } = session;
    expect(receive(session, changes)).toMatchObject({ ok: false, error: { code } });
    expect([session.document, session.revision, session.canUndo]).toEqual([document, 0, false]);
  });

  test('respect the limits', () => {
    const changes = changesOf(open(), add('c', 'n'));
    const session = open(sample(), { limits: { nodes: 8 } });
    expect(receive(session, changes)).toMatchObject({ error: { code: 'limit-exceeded' } });
  });
});

describe('revisions', () => {
  test('protect every kind of change', () => {
    const session = open();
    session.execute(rename('a', 'A'));
    session.execute(rename('b', 'B'));
    session.undo();
    const { document } = session;
    const outdated = { expectedRevision: 2 };
    expect(session.undo(outdated)).toBe(false);
    expect(session.redo(outdated)).toBe(false);
    for (const result of [
      session.execute(rename('c', 'C'), outdated),
      session.load(sample(), outdated),
    ]) {
      expect(result).toMatchObject({ ok: false, error: { code: 'revision-conflict' } });
    }
    expect([session.document, session.revision]).toEqual([document, 3]);
    expect(session.redo({ expectedRevision: 3 })).toBe(true);
    expect(session.undo({ expectedRevision: 4 })).toBe(true);
    expect(session.load(sample(), { expectedRevision: 5 })).toEqual({ ok: true, revision: 6 });
  });

  test('go on where a stored document has ended', () => {
    const session = open(sample(), { revision: 41 });
    expect([session.revision, session.hasUnsavedChanges]).toEqual([41, false]);
    session.execute(rename('a', 'A'));
    expect(session.prepareSave()).toMatchObject({ revision: 42, document: session.document });
  });

  test.each([-1, 1.5, NaN, Infinity])('cannot start at %s', (revision) => {
    expect(() => createSession(sample(), { revision })).toThrow(RangeError);
  });
});

/** Shows that the parts are enough for a server, its storage and two clients. */
test('two clients edit a document on a server that is stored slowly and restarts', async () => {
  interface Stored {
    readonly revision: number;
    readonly data: DocumentData;
  }
  const later = () => new Promise((resolve) => setTimeout(resolve, 1));
  let stored: Stored = { revision: 0, data: sample() };
  let isWriting = false;
  const write = async (content: Stored) => {
    expect(isWriting).toBe(false);
    isWriting = true;
    const text = JSON.stringify(content);
    await later();
    stored = JSON.parse(text) as Stored;
    isWriting = false;
  };

  let server: DocumentSession;
  let lastSave: Promise<void>;
  const start = () => {
    server = open(stored.data, { revision: stored.revision });
    lastSave = Promise.resolve();
  };
  /** Answers only when the change is stored, so that a restart cannot take it back. */
  const request = async (changes: readonly NodeChange[], expectedRevision?: number) => {
    await later();
    const result = receive(server, sent(changes), expectedRevision);
    lastSave = lastSave.then(async () => {
      const save = server.prepareSave();
      // Not `hasUnsavedChanges`: after an edit and its undo, only the revision is new.
      if (save.revision === stored.revision) return;
      await write({ revision: save.revision, data: save.document.toData() });
      save.confirm();
    });
    await lastSave;
    return sent(result);
  };
  start();

  const [one, two] = [open(), open()];
  const answers = await Promise.all([
    request(changesOf(one, rename('a', 'one'))),
    request(changesOf(two, rename('a', 'two'))),
    request(changesOf(two, rename('b', 'two'))),
  ]);
  expect(answers.map(({ ok }) => ok)).toEqual([true, false, true]);
  expect(stored.revision).toBe(2);

  // An edit and its undo before the next save. Their revisions must not be used again.
  const added = changesOf(one, add('c', 'n'));
  await Promise.all([request(added), request(reversed(added))]);
  expect(stored.revision).toBe(4);

  start();
  one.undo();
  const late = await request(changesOf(one, rename('c', 'one')), 2);
  expect(late).toMatchObject({ ok: false, error: { code: 'revision-conflict' } });
  // The refused client takes over the content of the server, and can go on.
  two.load(sent(stored.data));
  expect((await request(changesOf(two, rename('c', 'two')), stored.revision)).ok).toBe(true);
  expect(stored).toEqual({ revision: 5, data: two.document.toData() });
  expect(['a', 'b', 'c'].map((id) => two.document.get(id)?.title)).toEqual(['one', 'two', 'two']);
});
