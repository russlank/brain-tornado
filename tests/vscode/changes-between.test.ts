import { expect, test } from 'vitest';
import { createSession, type DocumentSnapshot } from '../../src/core/index.ts';
import { changesBetween } from '../../vscode/webview/changes-between.ts';
import { outline, snapshotOf, tree } from '../core/helpers.ts';

const open = (document: DocumentSnapshot) => {
  const result = createSession(document.toData());
  if (!result.ok) throw new Error(result.error.message);
  return result.session;
};

test('leads from one state of a document to the other', () => {
  const before = snapshotOf(tree({ root: ['a', 'b'], a: ['a1'] }));
  const edited = open(before);
  edited.execute({ type: 'delete-branch', nodeId: 'b' });
  edited.execute({ type: 'add-child', parentId: 'a', node: { id: 'a2', title: 'New' } });

  const session = open(before);
  const changes = changesBetween(before, edited.document) ?? [];
  expect(session.execute({ type: 'apply-changes', changes }).ok).toBe(true);
  expect(outline(session.document)).toBe('root(a(a1 a2))');
  expect(session.document.toData()).toEqual(edited.document.toData());
});

test('does not mix two different documents', () => {
  const document = snapshotOf(tree({ root: ['a'] }));
  const other = open(document).document.toData();
  const different = open(snapshotOf({ ...other, documentId: 'other' })).document;
  expect(changesBetween(document, different)).toBeUndefined();
});
