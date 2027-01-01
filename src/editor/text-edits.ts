import type { NodeId, Reference, SingleCommand } from '../core/index.ts';
import type { ActionContext } from './actions.ts';
import type { TextEdit } from './text-editor.ts';

type AddCommand = Extract<SingleCommand, { type: 'add-child' | 'insert-sibling' }>;

/**
 * An edit of the title of an existing idea. If someone else has changed the title meanwhile, the
 * text that the user has typed wins, and undo brings the other one back.
 */
export function renameEdit({ session, execute }: ActionContext, nodeId: NodeId): TextEdit {
  return {
    owner: { nodeId },
    name: 'Title',
    text: session.document.get(nodeId)?.title ?? '',
    commit: (title) => {
      // Someone else may have deleted the idea in the meantime.
      if (!session.document.get(nodeId)) return true;
      const command = { type: 'update-node', nodeId, changes: { title } } as const;
      return execute(command, 'Rename') !== undefined;
    },
    cancel: () => undefined,
  };
}

/** An edit of the label of a reference, which has none when the text is empty. */
export function labelEdit(
  { session, execute }: ActionContext,
  { fromId, toId, label = '' }: Reference,
): TextEdit {
  return {
    owner: { fromId, toId },
    name: 'Label',
    text: label,
    commit: (text) => {
      // Someone else may have changed or removed the reference in the meantime.
      const reference = session.document.referenceBetween(fromId, toId);
      if (!reference) return true;
      const command = { type: 'set-reference', ...reference, label: text.trim() } as const;
      return execute(command, 'Edit label') !== undefined;
    },
    cancel: () => undefined,
  };
}

/**
 * Adds an idea and returns the edit of its title. Both become one undo step. An idea that stays
 * without a title is removed again, together with every trace in the history. Returns undefined when
 * the idea could not be added.
 */
export function newIdeaEdit(context: ActionContext, command: AddCommand): TextEdit | undefined {
  const { session, view, execute } = context;
  const label = 'Add idea';
  const selectedBefore = view.selectedIds;
  const added = execute(command, label);
  const nodeId = added?.created[0];
  if (!added || nodeId === undefined) return undefined;
  let { revision } = added;
  view.select(nodeId);

  // Another view may edit the document while the title is typed, or a listener as soon as the idea
  // is added. Then it is no longer the last undo step and must be changed in an additional one.
  const withdraw = () => session.withdraw({ expectedRevision: revision });
  const rename = renameEdit(context, nodeId);
  const discard = () => {
    if (!withdraw() && session.document.get(nodeId)) {
      execute({ type: 'delete-branch', nodeId }, 'Delete');
    }
    view.select(...selectedBefore);
  };
  return {
    owner: { nodeId },
    name: 'Title',
    text: '',
    commit: (title) => {
      if (title.trim() === '') {
        discard();
        return true;
      }
      if (!withdraw()) return rename.commit(title);
      const sameNode = { ...command.node, id: nodeId };
      const result = execute({ ...command, node: { ...sameNode, title } }, label, () => {
        const restored = session.execute({ ...command, node: sameNode }, { label });
        if (restored.ok) revision = restored.revision;
      });
      view.select(nodeId);
      return result !== undefined;
    },
    cancel: discard,
  };
}
