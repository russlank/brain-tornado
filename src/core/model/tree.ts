import type { Issue, IssueCode } from '../result.ts';
import type { IdeaNode, NodeId } from './node.ts';
import { linkReferences, type Referrers } from './references.ts';

export interface NodeLookup {
  get(id: NodeId): IdeaNode | undefined;
}

export interface ParentLookup {
  /** The parent's ID; undefined for the root and for unknown IDs. */
  parentOf(id: NodeId): NodeId | undefined;
}

/** Checked branches beside each other. Parents and referrers are derived from the nodes. */
export interface Branches {
  readonly nodes: ReadonlyMap<NodeId, IdeaNode>;
  readonly parents: ReadonlyMap<NodeId, NodeId>;
  readonly referrers: Referrers;
}

/** Everything below one root. */
export interface Tree extends Branches {
  readonly rootId: NodeId;
}

/** A value read from input, or the reasons why it could not be read. */
export type Checked<T> =
  | { readonly value: T; readonly issues?: never }
  | { readonly value?: never; readonly issues: readonly Issue[] };

/** Lists a node and everything below it, each parent before its children, in sibling order. */
export function preorder(
  id: NodeId,
  childrenOf: (id: NodeId) => readonly NodeId[],
): [NodeId, ...NodeId[]] {
  const result: [NodeId, ...NodeId[]] = [id];
  const pending = [...childrenOf(id)].reverse();
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    result.push(next);
    const children = childrenOf(next);
    for (let i = children.length - 1; i >= 0; i--) pending.push(children[i] as NodeId);
  }
  return result;
}

/** IDs of a branch in the order of `preorder`; empty for an unknown ID. */
export function branchIds(source: NodeLookup, id: NodeId): NodeId[] {
  return source.get(id) ? preorder(id, (next) => source.get(next)?.children ?? []) : [];
}

/** Whether `id` is `branchId` itself or lies below it. */
export function isInBranch(source: ParentLookup, id: NodeId, branchId: NodeId): boolean {
  let current: NodeId | undefined = id;
  while (current !== undefined && current !== branchId) current = source.parentOf(current);
  return current !== undefined;
}

/** Checks that the nodes form one ordered tree below the root, in the same way as `checkBranches`. */
export function checkTree(rootId: NodeId, nodes: ReadonlyMap<NodeId, IdeaNode>): Checked<Tree> {
  const { value, issues } = checkBranches(new Set([rootId]), nodes);
  return issues ? { issues } : { value: { rootId, ...value } };
}

/**
 * Checks that the nodes form one ordered tree below each root, with references only among them. All
 * steps are iterative, so depth and cycles are harmless. The caller must not change `nodes`
 * afterwards.
 */
export function checkBranches(
  rootIds: ReadonlySet<NodeId>,
  nodes: ReadonlyMap<NodeId, IdeaNode>,
): Checked<Branches> {
  const missing = [...rootIds].filter((id) => !nodes.has(id));
  if (missing.length > 0) {
    return {
      issues: missing.map((id) => issue('missing-node', 'The root node does not exist.', id)),
    };
  }
  const { parents, issues } = linkParents(rootIds, nodes);
  issues.push(...findUnreachable(rootIds, nodes, parents));
  const { referrers, issues: referenceIssues } = linkReferences(nodes);
  for (const found of referenceIssues) issues.push(found);
  return issues.length > 0 ? { issues } : { value: { nodes, parents, referrers } };
}

function linkParents(rootIds: ReadonlySet<NodeId>, nodes: ReadonlyMap<NodeId, IdeaNode>) {
  const parents = new Map<NodeId, NodeId>();
  const issues: Issue[] = [];
  for (const { id, children } of nodes.values()) {
    for (const child of children) {
      const knownParent = parents.get(child);
      if (!nodes.has(child)) {
        issues.push(issue('missing-node', 'A child does not exist.', child));
      } else if (rootIds.has(child)) {
        issues.push(issue('root-has-parent', 'The root is a child.', child));
      } else if (knownParent === undefined) {
        parents.set(child, id);
      } else if (knownParent === id) {
        issues.push(issue('duplicate-child', 'A child is listed twice by its parent.', child));
      } else {
        issues.push(issue('multiple-parents', 'A node has two parents.', child));
      }
    }
  }
  return { parents, issues };
}

function* findUnreachable(
  rootIds: ReadonlySet<NodeId>,
  nodes: ReadonlyMap<NodeId, IdeaNode>,
  parents: ReadonlyMap<NodeId, NodeId>,
): Generator<Issue> {
  const reached = new Set<NodeId>();
  const reach = (start: NodeId) => {
    const pending = [start];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      if (reached.has(next)) continue;
      reached.add(next);
      for (const child of nodes.get(next)?.children ?? []) pending.push(child);
    }
  };

  rootIds.forEach(reach);
  for (const id of nodes.keys()) {
    if (rootIds.has(id) || parents.has(id)) continue;
    yield issue('orphan-node', 'A node has no parent.', id);
    reach(id);
  }
  // What neither a root nor an orphan leads to is in or below a cycle.
  for (const id of nodes.keys()) {
    if (!reached.has(id)) yield issue('cycle', 'A node is in or below a cycle.', id);
  }
}

function issue(code: IssueCode, message: string, nodeId: NodeId): Issue {
  return { code, message, nodeId };
}
