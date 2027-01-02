import type { NodeId } from '../core/index.ts';
import type { ActionContext } from './actions.ts';

/** Deletes branches in one step. Tells when a filter hides some of what goes away with them. */
export function deleteBranches(
  { view, execute, tell }: ActionContext,
  ids: readonly NodeId[],
  label: string,
): boolean {
  const hidden = view.isFiltered ? ids.reduce((sum, id) => sum + view.hiddenCountOf(id), 0) : 0;
  const commands = ids.map((nodeId) => ({ type: 'delete-branch', nodeId }) as const);
  const isDone = execute({ type: 'batch', commands }, label) !== undefined;
  if (isDone && hidden > 0) {
    const ideas = hidden === 1 ? '1 hidden idea was' : `${hidden} hidden ideas were`;
    tell(`${ideas} deleted, too. Undo brings everything back.`);
  }
  return isDone;
}
