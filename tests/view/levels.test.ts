import { beforeEach, expect, test } from 'vitest';
import { createSession, type DocumentSession } from '../../src/core/index.ts';
import {
  oneLevelLess,
  oneLevelMore,
  onlyMainBranches,
  ViewState,
  wholeBranch,
  type ViewChange,
} from '../../src/view/index.ts';
import { tree } from '../core/helpers.ts';

let session: DocumentSession;
let view: ViewState;

beforeEach(() => {
  const data = tree({ root: ['a', 'b', 'c'], a: ['a1', 'a2'], a1: ['x'], x: ['y'], b: ['b1'] });
  const opened = createSession(data);
  if (!opened.ok) throw new Error(opened.error.message);
  session = opened.session;
  view = new ViewState(session);
});

const ALL = 'root(a(a1(x(y)) a2) b(b1) c)';
function shown(id = 'root'): string {
  const children = view.visibleChildrenOf(id).map((child) => shown(child));
  return children.length > 0 ? `${id}(${children.join(' ')})` : id;
}
const more = () => view.collapseOnly(oneLevelMore(view) ?? []);
const less = () => view.collapseOnly(oneLevelLess(view) ?? view.collapsedIds);

test('goes level by level down to the branches of the root, and back', () => {
  const steps = [ALL, 'root(a(a1(x) a2) b(b1) c)', 'root(a(a1 a2) b(b1) c)', 'root(a b c)'];
  for (const step of steps) {
    expect(shown()).toBe(step);
    less();
  }
  expect(shown()).toBe('root(a b c)');
  expect(oneLevelLess(view)).toBeUndefined();
  for (const step of steps.toReversed()) {
    expect(shown()).toBe(step);
    more();
  }
  expect(oneLevelMore(view)).toBeUndefined();
});

test('after collapsing all, each branch opens by one level', () => {
  view.collapseOnly(onlyMainBranches(view));
  view.setCollapsed('a', false);
  expect(shown()).toBe('root(a(a1 a2) b c)');
  // The branch that is open already stays so.
  more();
  expect(shown()).toBe('root(a(a1 a2) b(b1) c)');
  view.collapseOnly([]);
  expect(shown()).toBe(ALL);
});

test('a whole branch is folded and unfolded, and others stay', () => {
  view.setCollapsed('b', true);
  view.select('y');
  view.collapseOnly(wholeBranch(view, 'a', true));
  expect([shown(), view.activeId]).toEqual(['root(a b c)', 'a']);
  view.setCollapsed('a', false);
  expect(shown()).toBe('root(a(a1 a2) b c)');
  view.collapseOnly(wholeBranch(view, 'a', false));
  expect(shown()).toBe('root(a(a1(x(y)) a2) b c)');
});

test('one level more also begins at a collapsed root', () => {
  view.setCollapsed('root', true);
  more();
  expect(shown()).toBe('root(a b c)');
});

test('what is selected moves to the visible branch, and nobody sees it hidden', () => {
  const changes: ViewChange[] = [];
  view.select('y', 'c', 'b1');
  view.subscribe((change) => changes.push(change));
  view.collapseOnly(onlyMainBranches(view));
  expect(view.selectedIds).toEqual(['c', 'a', 'b']);
  expect(changes).toEqual(['selection', 'collapse']);
  view.collapseOnly(onlyMainBranches(view));
  expect(changes).toHaveLength(2);
});

test('a hidden reference gives way to the branches around its ends', () => {
  session.execute({ type: 'set-reference', fromId: 'y', toId: 'b1', arrows: 'end' });
  view.selectReference('y', 'b1');
  view.collapseOnly(onlyMainBranches(view));
  expect([view.selectedReference, view.selectedIds]).toEqual([undefined, ['a', 'b']]);
});

test('never shows what a filter leaves out', () => {
  view.setFilter(() => new Set(['a', 'x']));
  expect(shown()).toBe('root(a(a1(x)))');
  view.collapseOnly(onlyMainBranches(view));
  expect(shown()).toBe('root(a)');
  more();
  more();
  expect(shown()).toBe('root(a(a1(x)))');
  expect(oneLevelMore(view)).toBeUndefined();
  view.setFilter();
  expect(shown()).toBe(ALL);
});
