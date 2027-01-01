import { expect, test } from 'vitest';
import type { DocumentSession, SingleCommand } from '../../src/core/index.ts';
import type { ActionContext } from '../../src/editor/actions.ts';
import { newIdeaEdit } from '../../src/editor/text-edits.ts';
import { ViewState } from '../../src/view/index.ts';
import { openSession, outline } from '../core/helpers.ts';

const rename = (nodeId: string, title: string): SingleCommand => ({
  type: 'update-node',
  nodeId,
  changes: { title },
});

/** What a new idea needs of the editor. */
function contextOf(session: DocumentSession): ActionContext {
  const execute: ActionContext['execute'] = (command, label, restore) => {
    const result = session.execute(command, { label });
    if (result.ok) return result;
    restore?.();
    return undefined;
  };
  return { session, view: new ViewState(session), execute } as unknown as ActionContext;
}

/** Runs a command as soon as the session reports the given kind of change, once. */
function answerWith(session: DocumentSession, type: 'edit' | 'undo', command: SingleCommand) {
  const end = session.subscribe((event) => {
    if (event.type !== type) return;
    end();
    session.execute(command, { label: 'Other' });
  });
}

function startIdea(session: DocumentSession) {
  const edit = newIdeaEdit(contextOf(session), { type: 'add-child', parentId: 'c', node });
  if (!edit) throw new Error('The idea was not added.');
  return edit;
}
const node = { title: '' };

test('a new idea and its title are one step', () => {
  const session = openSession();
  startIdea(session).commit('Mine');
  expect(outline(session.document)).toBe('root(a(a1 a2 a3) b(b1) c(new1))');
  session.undo();
  expect([outline(session.document), session.canUndo]).toEqual([
    'root(a(a1 a2 a3) b(b1) c)',
    false,
  ]);
});

test('giving up a new idea keeps an edit that a listener made because of it', () => {
  const session = openSession();
  answerWith(session, 'edit', rename('a', 'Theirs'));
  startIdea(session).cancel();
  expect(session.document.get('a')?.title).toBe('Theirs');
  expect(session.document.childrenOf('c')).toEqual([]);
});

test('naming a new idea keeps an edit that a listener made because of it', () => {
  const session = openSession();
  answerWith(session, 'edit', rename('a', 'Theirs'));
  startIdea(session).commit('Mine');
  expect(session.document.get('a')?.title).toBe('Theirs');
  expect(session.document.childrenOf('c').map(({ title }) => title)).toEqual(['Mine']);
});

test('an idea that cannot come back takes nothing else with it', () => {
  const session = openSession();
  const edit = startIdea(session);
  // While the edit replaces its empty idea, the parent disappears.
  answerWith(session, 'undo', { type: 'delete-branch', nodeId: 'c' });
  expect(edit.commit('Mine')).toBe(false);
  edit.cancel();
  expect(outline(session.document)).toBe('root(a(a1 a2 a3) b(b1))');
  expect(session.undoLabel).toBe('Other');
});
