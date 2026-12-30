import type { NodeId } from '../core/index.ts';
import type { ViewState } from './view-state.ts';

export type Direction = 'left' | 'right' | 'up' | 'down';

type VisibleTree = Pick<ViewState, 'document' | 'visibleChildrenOf'>;

/**
 * The node that an arrow key leads to. Left is the parent and right the middle child, which is
 * drawn at about the same height. Up and down stay on the same level but cross branches.
 */
export function neighborOf(
  view: VisibleTree,
  id: NodeId,
  direction: Direction,
): NodeId | undefined {
  switch (direction) {
    case 'left':
      return view.document.parentOf(id);
    case 'right': {
      const children = view.visibleChildrenOf(id);
      return children[Math.floor((children.length - 1) / 2)];
    }
    case 'up':
    case 'down': {
      const level = visibleLevel(view, view.document.ancestorsOf(id).length);
      return level[level.indexOf(id) + (direction === 'up' ? -1 : 1)];
    }
  }
}

/** All visible nodes with the given number of ancestors, from top to bottom. */
function visibleLevel(view: VisibleTree, depth: number): readonly NodeId[] {
  let level: readonly NodeId[] = [view.document.rootId];
  for (let i = 0; i < depth; i++) level = level.flatMap((id) => view.visibleChildrenOf(id));
  return level;
}
