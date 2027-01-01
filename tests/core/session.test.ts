import { describe, expect, test, vi } from 'vitest';
import {
  createDocument,
  createSession,
  type DocumentCommand,
  type DocumentData,
  type DocumentEvent,
  type SessionOptions,
} from '../../src/core/index.ts';
import { openSession as open, outline, sample, tree } from './helpers.ts';

const add = (parentId = 'c'): DocumentCommand => ({
  type: 'add-child',
  parentId,
  node: { title: 'New' },
});
const rename = (title: string): DocumentCommand => ({
  type: 'update-node',
  nodeId: 'a',
  changes: { title },
});
const invalid: DocumentCommand = { type: 'delete-branch', nodeId: 'root' };

describe('undo and redo', () => {
  test.each<[string, DocumentCommand]>([
    ['add', add()],
    ['update', { type: 'update-node', nodeId: 'a', changes: { notes: '' } }],
    ['delete', { type: 'delete-branch', nodeId: 'a' }],
    ['move', { type: 'move-branch', nodeId: 'a', parentId: 'b', index: 0 }],
    ['reorder', { type: 'reorder', nodeId: 'a1', index: 2 }],
    ['duplicate', { type: 'duplicate-branches', nodeIds: ['a'] }],
    [
      'batch',
      { type: 'batch', commands: [{ type: 'delete-branch', nodeId: 'b' }, add()] as never },
    ],
  ])('restore exact content: %s', (_name, command) => {
    const session = open();
    const before = session.document.toData();
    session.execute(command);
    const after = session.document.toData();
    expect(after).not.toEqual(before);
    for (let round = 0; round < 2; round++) {
      expect(session.undo()).toBe(true);
      expect(session.document.toData()).toStrictEqual(before);
      expect(session.redo()).toBe(true);
      expect(session.document.toData()).toStrictEqual(after);
    }
  });

  test('do nothing at the ends of the history', () => {
    const session = open();
    expect([session.undo(), session.redo(), session.revision]).toEqual([false, false, 0]);
  });

  test('only a successful edit with an effect discards the redo steps', () => {
    const session = open();
    session.execute(rename('A'));
    session.undo();
    expect(session.execute(invalid).ok).toBe(false);
    expect(session.execute(rename('a'))).toMatchObject({ ok: true, changed: false });
    expect(session.canRedo).toBe(true);
    session.execute(rename('B'));
    expect(session.canRedo).toBe(false);
  });

  test('a batch is one step', () => {
    const session = open();
    session.execute({ type: 'batch', commands: [rename('A'), add(), add()] as never });
    session.undo();
    expect(session.canUndo).toBe(false);
    expect(outline(session.document)).toBe('root(a(a1 a2 a3) b(b1) c)');
  });

  test('labels describe the next step', () => {
    const session = open();
    session.execute(rename('A'), { label: 'Rename' });
    expect([session.undoLabel, session.redoLabel]).toEqual(['Rename', undefined]);
    session.undo();
    expect([session.undoLabel, session.redoLabel]).toEqual([undefined, 'Rename']);
  });

  test('history is limited by entries and by changed nodes', () => {
    const undoSteps = (limits: SessionOptions['limits'], commands: DocumentCommand[]) => {
      const session = open(sample(), { limits: limits ?? {} });
      commands.forEach((command) => session.execute(command));
      let steps = 0;
      while (session.undo()) steps += 1;
      return steps;
    };
    const renames = ['1', '2', '3', '4', '5'].map(rename);
    expect(undoSteps({ historyEntries: 3 }, renames)).toBe(3);
    expect(undoSteps({ historyNodeChanges: 2 }, renames)).toBe(2);
    // Deleting "a" changes five nodes, more than the limit, but can still be undone.
    expect(
      undoSteps({ historyNodeChanges: 2 }, [...renames, { type: 'delete-branch', nodeId: 'a' }]),
    ).toBe(1);
  });
});

test('undone edits do not count towards the history limit', () => {
  const session = open(sample(), { limits: { historyNodeChanges: 2 } });
  for (let i = 0; i < 5; i++) {
    session.execute(rename(`undone ${i}`));
    session.undo();
  }
  session.execute(rename('A'));
  session.execute(rename('B'));
  expect([session.undo(), session.undo(), session.undo()]).toEqual([true, true, false]);
});

describe('withdrawing', () => {
  test('leaves no trace of the last edit, and brings the redo steps back', () => {
    const session = open();
    session.execute(rename('A'), { label: 'first' });
    session.execute(rename('B'), { label: 'second' });
    session.prepareSave().confirm();
    session.undo();
    const { document } = session;
    session.execute(add(), { label: 'third' });
    expect(session.canRedo).toBe(false);

    expect(session.withdraw()).toBe(true);
    expect(session.document.toData()).toEqual(document.toData());
    expect([session.undoLabel, session.redoLabel]).toEqual(['first', 'second']);
    session.redo();
    expect(session.document.get('a')?.title).toBe('B');
    expect(session.hasUnsavedChanges).toBe(false);
  });

  test('brings back the oldest step when the edit had pushed it out', () => {
    const session = open(sample(), { limits: { historyEntries: 2 } });
    for (const title of ['A', 'B', 'C']) session.execute(rename(title));
    session.withdraw();
    expect([session.undo(), session.undo(), session.undo()]).toEqual([true, true, false]);
    expect(session.document.get('a')?.title).toBe('a');
  });

  test('is possible only directly after an edit', () => {
    const session = open();
    expect(session.withdraw()).toBe(false);
    session.execute(rename('A'));
    session.undo();
    expect(session.withdraw()).toBe(false);
    session.redo();
    expect(session.withdraw()).toBe(false);
    session.execute(rename('B'));
    expect([session.withdraw(), session.withdraw()]).toEqual([true, false]);
    session.execute(rename('C'));
    session.load(sample());
    expect([session.withdraw(), session.revision]).toEqual([false, 7]);
  });

  test('can be limited to one edit', () => {
    const session = open();
    session.execute(rename('A'));
    expect(session.withdraw({ expectedRevision: 0 })).toBe(false);
    expect(session.document.get('a')?.title).toBe('A');
    expect(session.withdraw({ expectedRevision: 1 })).toBe(true);
  });
});

describe('rejected commands', () => {
  test('change nothing and notify nobody', () => {
    const session = open();
    const listener = vi.fn();
    session.subscribe(listener);
    const { document } = session;
    const failing: DocumentCommand = {
      type: 'batch',
      commands: [{ type: 'delete-branch', nodeId: 'a' }, invalid as never],
    };
    expect(session.execute(failing)).toMatchObject({ ok: false, error: { step: 1 } });
    expect(session.document).toBe(document);
    expect([session.revision, session.canUndo, session.hasUnsavedChanges]).toEqual([
      0,
      false,
      false,
    ]);
    expect(listener).not.toHaveBeenCalled();
  });

  test('an outdated revision is refused', () => {
    const session = open();
    session.execute(rename('A'), { expectedRevision: 0 });
    expect(session.execute(rename('B'), { expectedRevision: 0 })).toMatchObject({
      ok: false,
      error: { code: 'revision-conflict' },
    });
    expect(session.document.get('a')?.title).toBe('A');
  });
});

describe('events', () => {
  test('describe each change once', () => {
    const session = open();
    const events: DocumentEvent[] = [];
    session.subscribe((event) => events.push(event));
    session.execute(rename('A'), { origin: 'test', label: 'Rename' });
    session.undo();
    session.redo();
    session.load(tree({ r: [] }));

    expect(events.map((event) => [event.type, event.previousRevision, event.revision])).toEqual([
      ['edit', 0, 1],
      ['undo', 1, 2],
      ['redo', 2, 3],
      ['load', 3, 4],
    ]);
    expect(events[0]).toMatchObject({
      transactionId: 1,
      origin: 'test',
      label: 'Rename',
      changes: [{ nodeId: 'a', before: { title: 'a' }, after: { title: 'A' } }],
    });
    expect(events[1]).toMatchObject({
      transactionId: 1,
      changes: [{ nodeId: 'a', before: { title: 'A' }, after: { title: 'a' } }],
    });
    for (const [i, event] of events.entries()) {
      if (i > 0) expect(event.previousDocument).toBe(events[i - 1]?.document);
    }
    expect(events.at(-1)?.document).toBe(session.document);
  });

  test('a listener cannot damage the undo history', () => {
    const session = open();
    session.subscribe((event) => {
      if (event.type === 'load') return;
      const changes = event.changes as unknown as { before: unknown }[];
      expect(() => changes.pop()).toThrow(TypeError);
      expect(() => ((changes[0] as { before: unknown }).before = undefined)).toThrow(TypeError);
    });
    session.execute(rename('A'));
    session.undo();
    session.redo();
    session.undo();
    expect(session.document.toData()).toEqual(open().document.toData());
    expect.assertions(9);
  });

  test('a failing listener affects neither the commit nor other listeners', () => {
    const onListenerError = vi.fn();
    const session = open(sample(), { onListenerError });
    const error = new Error('listener');
    const second = vi.fn();
    session.subscribe(() => {
      throw error;
    });
    session.subscribe(second);
    expect(session.execute(rename('A'))).toMatchObject({ ok: true, changed: true });
    expect(session.document.get('a')?.title).toBe('A');
    expect(second).toHaveBeenCalledOnce();
    expect(onListenerError).toHaveBeenCalledExactlyOnceWith(error);
  });

  test('a failing report of a failing listener affects nobody either', async () => {
    const [failure, reportFailure] = [new Error('listener'), new Error('report')];
    const unhandled = new Promise((resolve) => process.once('unhandledRejection', resolve));
    const session = open(sample(), {
      onListenerError: () => {
        throw reportFailure;
      },
    });
    const second = vi.fn();
    const end = session.subscribe(() => {
      end();
      throw failure;
    });
    session.subscribe(second);
    expect(session.execute(rename('A'))).toMatchObject({ ok: true, changed: true });
    session.execute(rename('B'));
    expect(second.mock.calls.map(([event]) => (event as DocumentEvent).revision)).toEqual([1, 2]);
    // It is still seen, with both reasons.
    expect(await unhandled).toMatchObject({ errors: [failure, reportFailure] });
  });

  test('a result has the revision of its own change, not of one that a listener made', () => {
    const session = open();
    session.subscribe((event) => {
      if (event.revision % 2 === 1) session.execute(rename(`B${event.revision}`));
    });
    expect(session.execute(rename('A'))).toMatchObject({ revision: 1 });
    expect(session.load(sample())).toMatchObject({ revision: 3 });
    expect(session.revision).toBe(4);
  });

  test('an edit made by a listener is applied at once and announced afterwards', () => {
    const session = open();
    const log: string[] = [];
    session.subscribe((event) => {
      log.push(`first ${event.revision}`);
      if (event.revision === 1) {
        expect(session.execute(rename('B'))).toMatchObject({ ok: true, revision: 2 });
        expect(session.document.get('a')?.title).toBe('B');
        log.push('edited');
      }
    });
    session.subscribe((event) =>
      log.push(`second ${event.revision} ${event.document.get('a')?.title}`),
    );
    session.execute(rename('A'));
    expect(log).toEqual(['first 1', 'edited', 'second 1 A', 'first 2', 'second 2 B']);
  });

  test('subscriptions start and end immediately and are independent', () => {
    const session = open();
    const late = vi.fn();
    const shared = vi.fn();
    const endFirst = session.subscribe(shared);
    session.subscribe(shared);
    const endSubscriber = session.subscribe(() => {
      session.subscribe(late);
      endRemoved();
      endSubscriber();
    });
    const removed = vi.fn();
    const endRemoved = session.subscribe(removed);

    session.execute(rename('A'));
    expect(shared).toHaveBeenCalledTimes(2);
    expect(late).not.toHaveBeenCalled();
    expect(removed).not.toHaveBeenCalled();

    endFirst();
    endFirst();
    session.execute(rename('B'));
    expect(shared).toHaveBeenCalledTimes(3);
    expect(late).toHaveBeenCalledOnce();
  });
});

describe('saved state', () => {
  test('undo and redo across the saved content', () => {
    const session = open();
    session.execute(rename('A'));
    expect(session.hasUnsavedChanges).toBe(true);
    session.prepareSave().confirm();
    expect(session.hasUnsavedChanges).toBe(false);
    session.undo();
    expect(session.hasUnsavedChanges).toBe(true);
    session.redo();
    expect(session.hasUnsavedChanges).toBe(false);
  });

  test('saved content that was undone and replaced cannot come back', () => {
    const session = open();
    session.execute(rename('A'));
    session.prepareSave().confirm();
    session.undo();
    session.execute(rename('B'));
    session.undo();
    expect(session.hasUnsavedChanges).toBe(true);
  });

  test('an edit made while saving stays unsaved', () => {
    const session = open();
    session.execute(rename('A'));
    const save = session.prepareSave();
    session.execute(rename('B'));
    save.confirm();
    expect(save.document.get('a')?.title).toBe('A');
    expect(session.hasUnsavedChanges).toBe(true);
    session.undo();
    expect(session.hasUnsavedChanges).toBe(false);
  });

  test('loaded content can count as unsaved until it is saved', () => {
    const session = open();
    session.load(sample(), { unsaved: true });
    expect(session.hasUnsavedChanges).toBe(true);
    session.execute(rename('A'));
    session.undo();
    expect(session.hasUnsavedChanges).toBe(true);
    session.prepareSave().confirm();
    expect(session.hasUnsavedChanges).toBe(false);
  });

  test('a save that ends after another document was loaded is ignored', () => {
    const session = open();
    session.execute(rename('A'));
    const save = session.prepareSave();
    session.load(sample());
    save.confirm();
    expect(session.hasUnsavedChanges).toBe(false);
    session.execute(rename('B'));
    expect(session.hasUnsavedChanges).toBe(true);
  });
});

describe('loading', () => {
  test('starts a new baseline', () => {
    const session = open();
    session.execute(rename('A'));
    session.undo();
    session.execute(rename('B'));
    expect(session.load(tree({ r: ['x'] }))).toEqual({ ok: true, revision: 4 });
    expect(outline(session.document)).toBe('r(x)');
    expect([session.canUndo, session.canRedo, session.hasUnsavedChanges]).toEqual([
      false,
      false,
      false,
    ]);
  });

  test('invalid data changes nothing', () => {
    const session = open();
    session.execute(rename('A'));
    const { document } = session;
    expect(session.load(tree({ r: ['r'] }))).toMatchObject({
      ok: false,
      error: { code: 'invalid-document', issues: [{ code: 'root-has-parent' }] },
    });
    expect(session.document).toBe(document);
    expect([session.revision, session.canUndo, session.hasUnsavedChanges]).toEqual([1, true, true]);
    expect(createSession({} as DocumentData).ok).toBe(false);
  });
});

test('two sessions are independent', () => {
  const data = createDocument('Shared');
  const [one, two] = [open(data), open(data)];
  one.execute(add(data.rootId));
  expect([one.document.size, two.document.size]).toEqual([2, 1]);
});
