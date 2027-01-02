import { beforeEach, describe, expect, test } from 'vitest';
import { createSession, type DocumentSession } from '../../src/core/index.ts';
import { neighborOf, ViewState, type Direction, type ViewChange } from '../../src/view/index.ts';
import { sample, tree } from '../core/helpers.ts';

let session: DocumentSession;
let view: ViewState;
let changes: ViewChange[];

// root(a(a1 a2 a3) b(b1) c)
beforeEach(() => {
  const opened = createSession(sample());
  if (!opened.ok) throw new Error(opened.error.message);
  session = opened.session;
  view = new ViewState(session);
  changes = [];
  view.subscribe((change) => changes.push(change));
});

test('starts with the root selected and everything expanded', () => {
  expect(view.activeId).toBe('root');
  expect(view.visibleChildrenOf('a')).toEqual(['a1', 'a2', 'a3']);
});

test('view changes touch neither document nor history', () => {
  view.select('a');
  view.setCollapsed('a', true);
  view.setCamera({ x: 1, y: 2, scale: 3 });
  expect([session.revision, session.canUndo, session.hasUnsavedChanges]).toEqual([0, false, false]);
  expect(changes).toEqual(['selection', 'collapse', 'camera']);
});

test('nobody can change the view without an announcement', () => {
  const camera = { x: 1, y: 2, scale: 3 };
  view.setCamera(camera);
  camera.scale = 0;
  expect(view.camera).toEqual({ x: 1, y: 2, scale: 3 });
  const attempts = [
    () => Object.assign(view.camera, { scale: 0 }),
    () => (view.selectedIds as string[]).push('a'),
  ];
  for (const attempt of attempts) expect(attempt).toThrow(TypeError);
});

test.each([
  { x: NaN, y: 0, scale: 1 },
  { x: 0, y: Infinity, scale: 1 },
  { x: 0, y: 0, scale: 0 },
  { x: 0, y: 0, scale: -1 },
  { x: 0, y: 0, scale: Infinity },
])('refuses a camera that shows nothing: %o', (camera) => {
  const before = view.camera;
  expect(() => view.setCamera(camera)).toThrow(RangeError);
  expect(view.camera).toBe(before);
});

test('changes without effect are not announced', () => {
  view.select('root');
  view.select('unknown');
  view.setCollapsed('a', false);
  view.setCollapsed('c', true);
  view.setCollapsed('unknown', true);
  expect(changes).toEqual([]);
  expect(view.activeId).toBe('root');
});

test('collapsing hides children and moves a hidden selection to the branch', () => {
  view.select('a2');
  view.setCollapsed('a', true);
  expect(view.visibleChildrenOf('a')).toEqual([]);
  expect(view.activeId).toBe('a');
});

test('selecting a hidden node expands the branches around it', () => {
  view.setCollapsed('a', true);
  view.setCollapsed('root', true);
  view.select('a2');
  expect([view.isCollapsed('root'), view.isCollapsed('a')]).toEqual([false, false]);
});

test('when the selected node is deleted, the closest remaining ancestor is selected', () => {
  view.select('a2');
  session.execute({ type: 'delete-branch', nodeId: 'a' });
  expect(view.activeId).toBe('root');
  session.undo();
  expect(view.activeId).toBe('root');
});

test('a selected node stays selected and visible when it is moved into a collapsed branch', () => {
  view.setCollapsed('b', true);
  view.select('c');
  session.execute({ type: 'move-branch', nodeId: 'c', parentId: 'b' });
  expect([view.activeId, view.isCollapsed('b')]).toEqual(['c', false]);
});

test('a branch that lost its children is no longer collapsed', () => {
  view.setCollapsed('b', true);
  session.execute({ type: 'delete-branch', nodeId: 'b1' });
  session.undo();
  expect(view.isCollapsed('b')).toBe(false);
});

test('an empty selection stays empty', () => {
  view.select();
  session.execute({ type: 'delete-branch', nodeId: 'a' });
  expect(view.activeId).toBeUndefined();
});

describe('several selected nodes', () => {
  test('are kept in the order of selection, the last one active', () => {
    view.select('a1', 'c', 'a1');
    view.addToSelection('b');
    view.addToSelection('a1');
    expect([view.selectedIds, view.activeId]).toEqual([['c', 'b', 'a1'], 'a1']);
    view.toggleSelected('a1');
    view.toggleSelected('a2');
    expect(view.selectedIds).toEqual(['c', 'b', 'a2']);
  });

  test('lose only those that are deleted', () => {
    view.select('a1', 'c', 'a2');
    session.execute({ type: 'delete-branch', nodeId: 'a2' });
    expect(view.selectedIds).toEqual(['a1', 'c']);
  });

  test('are replaced by the branch that hides them', () => {
    view.select('a1', 'c', 'a2');
    view.setCollapsed('a', true);
    expect(view.selectedIds).toEqual(['c', 'a']);
    view.select('c', 'b1');
    view.setCollapsed('a', false);
    expect(view.selectedIds).toEqual(['c', 'b1']);
  });

  test('deselecting the last one leaves nothing selected', () => {
    view.toggleSelected('root');
    expect([view.selectedIds, view.activeId]).toEqual([[], undefined]);
  });
});

test.each<[string, Direction, string | undefined]>([
  ['a2', 'left', 'a'],
  ['root', 'left', undefined],
  ['a', 'right', 'a2'],
  ['root', 'right', 'b'],
  ['c', 'right', undefined],
  ['a2', 'up', 'a1'],
  ['a1', 'up', undefined],
  ['a3', 'down', 'b1'],
  ['b1', 'down', undefined],
  ['b', 'down', 'c'],
  ['root', 'down', undefined],
])('from %s, %s leads to %s', (id, direction, expected) => {
  expect(neighborOf(view, id, direction)).toBe(expected);
});

test('navigation skips collapsed branches', () => {
  view.setCollapsed('a', true);
  expect(neighborOf(view, 'a', 'right')).toBeUndefined();
  expect(neighborOf(view, 'b1', 'up')).toBeUndefined();
});

test('loading a document resets selection and collapsed branches', () => {
  view.setCollapsed('a', true);
  session.load(tree({ a: ['a1'] }));
  expect([view.activeId, view.isCollapsed('a')]).toEqual(['a', false]);
});

test('two views of one session are independent, and a disposed view stops following', () => {
  const other = new ViewState(session);
  other.setCollapsed('a', true);
  expect(view.isCollapsed('a')).toBe(false);
  other.dispose();
  session.execute({ type: 'delete-branch', nodeId: 'a' });
  expect(other.document.get('a')).toBeDefined();
  expect(view.document.get('a')).toBeUndefined();
});

describe('a selected reference', () => {
  beforeEach(() => {
    session.execute({ type: 'set-reference', fromId: 'a1', toId: 'b1', arrows: 'end' });
    view.setCollapsed('a', true);
    view.selectReference('b1', 'a1');
  });
  const ends = () => {
    const reference = view.selectedReference;
    return reference && [reference.fromId, reference.toId, reference.arrows];
  };

  test('takes the place of selected nodes and shows both ends', () => {
    expect(ends()).toEqual(['a1', 'b1', 'end']);
    expect([view.selectedIds, view.activeId]).toEqual([[], undefined]);
    expect(view.isCollapsed('a')).toBe(false);
    view.select('c');
    expect([ends(), view.activeId]).toEqual([undefined, 'c']);
  });

  test('stays while it exists, also with other arrows', () => {
    session.execute({ type: 'set-reference', fromId: 'b1', toId: 'a1', arrows: 'both' });
    expect(view.selectedReference?.arrows).toBe('both');
    session.execute({ type: 'update-node', nodeId: 'c', changes: { title: 'x' } });
    expect(view.selectedReference?.arrows).toBe('both');
  });

  test('is not announced again when nothing about it changes', () => {
    changes = [];
    view.selectReference('a1', 'b1');
    session.execute({ type: 'update-node', nodeId: 'c', changes: { title: 'y' } });
    expect(changes).toEqual([]);
    session.execute({ type: 'set-reference', fromId: 'a1', toId: 'b1', arrows: 'end', label: 'x' });
    expect(changes).toEqual(['selection']);
  });

  test('leaves the selection to an idea when it is gone', () => {
    session.execute({ type: 'remove-reference', fromId: 'a1', toId: 'b1' });
    expect([ends(), view.activeId]).toEqual([undefined, 'a1']);
    session.undo();
    view.selectReference('a1', 'b1');
    session.execute({ type: 'delete-branch', nodeId: 'a1' });
    expect([ends(), view.activeId]).toEqual([undefined, 'b1']);
  });

  test('gives way to a branch collapsed around one of its ends', () => {
    view.setCollapsed('b', true);
    expect([ends(), view.activeId]).toEqual([undefined, 'b']);
  });

  test('does nothing for ideas without a reference between them', () => {
    view.selectReference('a1', 'c');
    expect(ends()).toEqual(['a1', 'b1', 'end']);
  });
});

describe('a filter', () => {
  const only =
    (...ids: string[]) =>
    () =>
      new Set(ids);
  /** All visible nodes, from top to bottom. */
  const shown = (id = view.document.rootId): string[] => [
    id,
    ...view.visibleChildrenOf(id).flatMap((child) => shown(child)),
  ];
  const edit = (command: Parameters<DocumentSession['execute']>[0]) => {
    const result = session.execute(command);
    if (!result.ok) throw new Error(result.error.message);
    return result;
  };

  test('shows what it chooses and the way there', () => {
    view.setFilter(only('a2', 'b'));
    expect(shown()).toEqual(['root', 'a', 'a2', 'b']);
    expect(shown().filter((id) => view.isOnTheWay(id))).toEqual(['root', 'a']);
    expect(view.hiddenCountOf('root')).toBe(4);
    expect(changes).toEqual(['filter']);
    view.setFilter();
    expect(shown()).toHaveLength(8);
    expect([view.isFiltered, view.isOnTheWay('a')]).toEqual([false, false]);
  });

  test('looks into collapsed branches, which are as before afterwards', () => {
    view.setCollapsed('a', true);
    view.setFilter(only('a2'));
    expect(shown()).toEqual(['root', 'a', 'a2']);
    view.setCollapsed('root', true);
    view.setFilter(only('a3'));
    expect(shown()).toEqual(['root', 'a', 'a3']);
    view.setFilter();
    expect(shown()).toEqual(['root', 'a', 'b', 'b1', 'c']);
  });

  test('keeps what is selected in view', () => {
    view.select('a1');
    view.setFilter(only('a2'));
    expect(view.selectedIds).toEqual(['a']);
    view.select('b1');
    expect(shown()).toEqual(['root', 'a', 'a2', 'b', 'b1']);
    expect([view.isOnTheWay('b'), view.isOnTheWay('b1')]).toEqual([true, false]);
    view.setCollapsed('b', true);
    view.setCollapsed('b', false);
    expect(shown()).toContain('b1');
  });

  test('a selected idea stays visible when the filter ends', () => {
    view.setCollapsed('a', true);
    view.setFilter(only('a2'));
    view.select('a2');
    view.setFilter();
    expect(view.selectedIds).toEqual(['a2']);
    expect(view.isCollapsed('a')).toBe(false);
  });

  test('expanding shows the children that do not match', () => {
    view.setFilter(only('a'));
    expect(view.isCollapsed('a')).toBe(true);
    view.setCollapsed('a', false);
    expect(shown()).toEqual(['root', 'a', 'a1', 'a2', 'a3']);
    view.setCollapsed('a', true);
    expect(shown()).toEqual(['root', 'a']);
  });

  test('follows the document, and new or renamed ideas do not disappear', () => {
    view.setFilter((document) => {
      const ids = document.readingOrder();
      return new Set(ids.filter((id) => document.get(id)?.title.startsWith('a')));
    });
    edit({ type: 'update-node', nodeId: 'c', changes: { title: 'also' } });
    expect(shown()).toEqual(['root', 'a', 'a1', 'a2', 'a3', 'c']);
    const added = edit({ type: 'add-child', parentId: 'c', node: { title: '' } }).created[0] ?? '';
    view.select(added);
    edit({ type: 'update-node', nodeId: added, changes: { title: 'new' } });
    view.select('root');
    expect(shown()).toContain(added);
    edit({ type: 'delete-branch', nodeId: 'a' });
    expect(shown()).toEqual(['root', 'c', added]);
  });

  test('may find nothing', () => {
    view.select('a1', 'b1');
    view.setFilter(only());
    expect(shown()).toEqual(['root']);
    expect(view.selectedIds).toEqual(['root']);
  });

  test('whoever listens never sees a selected idea that is hidden', () => {
    const wrong: string[] = [];
    view.subscribe((change) => {
      for (const id of view.selectedIds) if (!shown().includes(id)) wrong.push(`${change}: ${id}`);
    });
    view.select('a1');
    view.setFilter(only('b1'));
    view.select('a2');
    view.setCollapsed('a', true);
    view.setFilter(only('b1'));
    view.select('b1');
    view.setFilter();
    view.setFilter(only('c'));
    view.select('a3');
    session.load(tree({ other: ['x'] }));
    expect([wrong, view.selectedIds]).toEqual([[], ['other']]);
  });

  test('ends when a document is loaded', () => {
    view.setCollapsed('a', true);
    view.setFilter(only('b'));
    session.load(sample());
    expect(view.isFiltered).toBe(false);
    expect(shown()).toHaveLength(8);
  });
});
