import type { NodeId, SingleCommand } from '../core/index.ts';
import type { ActionContext } from './actions.ts';
import type { TitleEdit } from './title-editor.ts';

type AddCommand = Extract<SingleCommand, { type: 'add-child' | 'insert-sibling' }>;

/** An edit of the title of an existing idea. */
export function renameEdit({ session, execute }: ActionContext, nodeId: NodeId): TitleEdit {
  return {
    nodeId,
    title: session.document.get(nodeId)?.title ?? '',
    commit: (title) => {
      // Someone else may have deleted the idea in the meantime.
      if (!session.document.get(nodeId)) return true;
      const command = { type: 'update-node', nodeId, changes: { title } } as const;
      return execute(command, 'Rename') !== undefined;
    },
    cancel: () => undefined,
  };
}

/**
 * Adds an idea and returns the edit of its title. Both become one undo step, and an idea that stays
 * without a title is removed again. Returns undefined when the idea could not be added.
 */
export function newIdeaEdit(context: ActionContext, command: AddCommand): TitleEdit | undefined {
  const { session, view, execute } = context;
  const label = 'Add idea';
  const selectedBefore = view.selectedIds;
  const added = execute(command, label);
  const nodeId = added?.created[0];
  if (!added || nodeId === undefined) return undefined;
  let { revision } = added;
  view.select(nodeId);

  // Another view may edit the document while the title is typed. Then the added idea is no longer
  // the last undo step and must be changed in an additional one.
  const isLastEdit = () => session.revision === revision;
  const rename = renameEdit(context, nodeId);
  const discard = () => {
    if (isLastEdit()) session.undo();
    else if (session.document.get(nodeId)) execute({ type: 'delete-branch', nodeId }, 'Delete');
    view.select(...selectedBefore);
  };
  return {
    nodeId,
    title: '',
    commit: (title) => {
      if (title.trim() === '') {
        discard();
        return true;
      }
      if (!isLastEdit()) return rename.commit(title);
      session.undo();
      const titled = { ...command, node: { ...command.node, id: nodeId, title } };
      const result = execute(titled, label, () => {
        session.redo();
        revision = session.revision;
      });
      view.select(nodeId);
      return result !== undefined;
    },
    cancel: discard,
  };
}
