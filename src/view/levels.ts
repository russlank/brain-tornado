import type { NodeId } from '../core/index.ts';
import type { ViewState } from './view-state.ts';

type Branches = Pick<ViewState, 'document' | 'collapsedIds' | 'visibleChildrenOf'>;

/** Which branches to collapse to see one level more; undefined when no branch is collapsed. */
export function oneLevelMore(view: Branches): ReadonlySet<NodeId> | undefined {
  const { collapsedIds, document } = view;
  const opened = visibleLevels(view)
    .map((ids) => ids.filter((id) => collapsedIds.has(id)))
    .find((ids) => ids.length > 0);
  if (!opened) return undefined;
  const collapsed = new Set(collapsedIds);
  for (const id of opened) {
    collapsed.delete(id);
    // Otherwise the levels below would appear together with this one.
    for (const child of document.get(id)?.children ?? []) collapsed.add(child);
  }
  return collapsed;
}

/** The same for one level less. The branches of the root are always left. */
export function oneLevelLess(view: Branches): ReadonlySet<NodeId> | undefined {
  const levels = visibleLevels(view);
  return levels.length > 2 ? new Set([...view.collapsedIds, ...(levels.at(-2) ?? [])]) : undefined;
}

/** Which branches are collapsed when one of them changes together with everything inside. */
export function wholeBranch(
  { collapsedIds, document }: Branches,
  id: NodeId,
  isCollapsed: boolean,
): ReadonlySet<NodeId> {
  const collapsed = new Set(collapsedIds);
  for (const inside of [id, ...document.descendantsOf(id)]) {
    if (isCollapsed) collapsed.add(inside);
    else collapsed.delete(inside);
  }
  return collapsed;
}

/** Which branches to collapse to see only the root and its branches. */
export function onlyMainBranches({ document }: Branches): ReadonlySet<NodeId> {
  return new Set(document.descendantsOf(document.rootId));
}

function visibleLevels(view: Branches): NodeId[][] {
  const levels: NodeId[][] = [];
  let ids: readonly NodeId[] = [view.document.rootId];
  while (ids.length > 0) {
    levels.push([...ids]);
    ids = ids.flatMap((id) => view.visibleChildrenOf(id));
  }
  return levels;
}
