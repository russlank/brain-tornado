import { sameNode, type IdeaNode, type NodeId } from '../model/node.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';
import { checkTree, type Checked, type Tree } from '../model/tree.ts';

/** One node before and after a change. `before` is absent for new nodes, `after` for removed ones. */
export interface NodeChange {
  readonly nodeId: NodeId;
  readonly before: IdeaNode | undefined;
  readonly after: IdeaNode | undefined;
}

/** What a command does to a document. */
export interface CommandEffect {
  readonly document: DocumentSnapshot;
  /** Empty when the command had no effect; `document` is then the original object. */
  readonly changes: readonly NodeChange[];
  /** For each added node or branch still present at the end, its top node, in command order. */
  readonly created: readonly NodeId[];
}

export function isEffective({ before, after }: NodeChange): boolean {
  return !sameNode(before, after);
}

/** Frozen, because all event listeners share the result. */
export function reverseChanges(changes: readonly NodeChange[]): readonly NodeChange[] {
  return Object.freeze(
    changes.map(({ nodeId, before, after }) =>
      Object.freeze({ nodeId, before: after, after: before }),
    ),
  );
}

/** The tree that results from the changes, or the reasons why it is not one. */
export function changedTree(
  document: DocumentSnapshot,
  changes: readonly NodeChange[],
): Checked<Tree> {
  const nodes = new Map<NodeId, IdeaNode>();
  for (const node of document.nodes()) nodes.set(node.id, node);
  for (const { nodeId, after } of changes) {
    if (after) nodes.set(nodeId, after);
    else nodes.delete(nodeId);
  }
  return checkTree(document.rootId, nodes);
}

/** Produces the document that results from changes that are known to be right. */
export function applyChanges(
  document: DocumentSnapshot,
  changes: readonly NodeChange[],
): DocumentSnapshot {
  const tree = changedTree(document, changes);
  // Commands check their input, so this is a fault in the engine and not a user error.
  if (tree.issues) throw new Error(`Broken change: ${JSON.stringify(tree.issues.slice(0, 5))}`);
  return document.withTree(tree.value);
}
