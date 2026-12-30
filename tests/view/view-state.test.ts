import { beforeEach, expect, test } from 'vitest';
import { createSession, type DocumentSession } from '../../src/core/index.ts';
import { ViewState, type ViewChange } from '../../src/view/index.ts';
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
  expect(view.selectedId).toBe('root');
  expect(view.visibleChildrenOf('a')).toEqual(['a1', 'a2', 'a3']);
});

test('view changes touch neither document nor history', () => {
  view.select('a');
  view.setCollapsed('a', true);
  view.setCamera({ x: 1, y: 2, scale: 3 });
  expect([session.revision, session.canUndo, session.hasUnsavedChanges]).toEqual([0, false, false]);
  expect(changes).toEqual(['selection', 'collapse', 'camera']);
});

test('changes without effect are not announced', () => {
  view.select('root');
  view.select('unknown');
  view.setCollapsed('a', false);
  view.setCollapsed('c', true);
  view.setCollapsed('unknown', true);
  expect(changes).toEqual([]);
  expect(view.selectedId).toBe('root');
});

test('collapsing hides children and moves a hidden selection to the branch', () => {
  view.select('a2');
  view.setCollapsed('a', true);
  expect(view.visibleChildrenOf('a')).toEqual([]);
  expect(view.selectedId).toBe('a');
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
  expect(view.selectedId).toBe('root');
  session.undo();
  expect(view.selectedId).toBe('root');
});

test('a selected node stays selected and visible when it is moved into a collapsed branch', () => {
  view.setCollapsed('b', true);
  view.select('c');
  session.execute({ type: 'move-branch', nodeId: 'c', parentId: 'b' });
  expect([view.selectedId, view.isCollapsed('b')]).toEqual(['c', false]);
});

test('a branch that lost its children is no longer collapsed', () => {
  view.setCollapsed('b', true);
  session.execute({ type: 'delete-branch', nodeId: 'b1' });
  session.undo();
  expect(view.isCollapsed('b')).toBe(false);
});

test('an empty selection stays empty', () => {
  view.select(undefined);
  session.execute({ type: 'delete-branch', nodeId: 'a' });
  expect(view.selectedId).toBeUndefined();
});

test('loading a document resets selection and collapsed branches', () => {
  view.setCollapsed('a', true);
  session.load(tree({ a: ['a1'] }));
  expect([view.selectedId, view.isCollapsed('a')]).toEqual(['a', false]);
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
