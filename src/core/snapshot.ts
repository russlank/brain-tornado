import type { JsonObject } from './json.ts';
import type { DocumentData, IdeaNode, NodeId } from './model.ts';
import type { Issue } from './result.ts';

/** Anything that can look up nodes and parents: a snapshot, or a transaction in progress. */
export interface NodeSource {
  get(id: NodeId): IdeaNode | undefined;
  parentOf(id: NodeId): NodeId | undefined;
}

/** IDs of a branch, starting with its root, each node before its children. */
export function branchIds(source: NodeSource, id: NodeId): NodeId[] {
  const result: NodeId[] = [];
  const pending = source.get(id) ? [id] : [];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    result.push(next);
    const children = source.get(next)?.children ?? [];
    for (let i = children.length - 1; i >= 0; i--) pending.push(children[i] as NodeId);
  }
  return result;
}

/** Whether `id` is `branchId` itself or lies below it. */
export function isInBranch(source: NodeSource, id: NodeId, branchId: NodeId): boolean {
  let current: NodeId | undefined = id;
  while (current !== undefined && current !== branchId) current = source.parentOf(current);
  return current !== undefined;
}

export interface DocumentHeader {
  readonly documentId: string;
  readonly rootId: NodeId;
  readonly presentation?: JsonObject;
}

/** An immutable, valid document. Every committed change produces a new one. */
export class DocumentSnapshot implements NodeSource {
  readonly documentId: string;
  readonly rootId: NodeId;
  readonly presentation: JsonObject | undefined;
  readonly #nodes: ReadonlyMap<NodeId, IdeaNode>;
  readonly #parents: ReadonlyMap<NodeId, NodeId>;

  /** Use `buildSnapshot`, which checks the tree. */
  constructor(
    header: DocumentHeader,
    nodes: ReadonlyMap<NodeId, IdeaNode>,
    parents: ReadonlyMap<NodeId, NodeId>,
  ) {
    this.documentId = header.documentId;
    this.rootId = header.rootId;
    this.presentation = header.presentation;
    this.#nodes = nodes;
    this.#parents = parents;
    Object.freeze(this);
  }

  /** Number of nodes. */
  get size(): number {
    return this.#nodes.size;
  }

  get(id: NodeId): IdeaNode | undefined {
    return this.#nodes.get(id);
  }

  /** The parent's ID; undefined for the root and for unknown IDs. */
  parentOf(id: NodeId): NodeId | undefined {
    return this.#parents.get(id);
  }

  /** Child nodes in sibling order; empty for unknown IDs. */
  childrenOf(id: NodeId): IdeaNode[] {
    return (this.get(id)?.children ?? []).map((child) => this.#nodes.get(child) as IdeaNode);
  }

  /** IDs from the parent up to the root. */
  ancestorsOf(id: NodeId): NodeId[] {
    const result: NodeId[] = [];
    for (let up = this.parentOf(id); up !== undefined; up = this.parentOf(up)) result.push(up);
    return result;
  }

  /** IDs below a node, each parent before its children, in sibling order. */
  descendantsOf(id: NodeId): NodeId[] {
    return branchIds(this, id).slice(1);
  }

  /** A plain copy. Nodes are listed in tree order, so equal documents give equal output. */
  toData(): DocumentData {
    const nodes: Record<NodeId, IdeaNode> = {};
    for (const id of branchIds(this, this.rootId)) nodes[id] = this.#nodes.get(id) as IdeaNode;
    return {
      documentId: this.documentId,
      rootId: this.rootId,
      nodes,
      ...(this.presentation && { presentation: this.presentation }),
    };
  }

  /** For the engine: a copy of the node table that may be changed. */
  copyNodes(): Map<NodeId, IdeaNode> {
    return new Map(this.#nodes);
  }
}

export type BuildResult =
  | { readonly snapshot: DocumentSnapshot; readonly issues?: never }
  | { readonly snapshot?: never; readonly issues: readonly Issue[] };

/** Checks every rule of the tree and builds a snapshot. The caller must not change `nodes` later. */
export function buildSnapshot(
  header: DocumentHeader,
  nodes: ReadonlyMap<NodeId, IdeaNode>,
): BuildResult {
  const { rootId } = header;
  if (!nodes.has(rootId)) {
    return {
      issues: [{ code: 'missing-node', message: 'The root node does not exist.', nodeId: rootId }],
    };
  }

  const issues: Issue[] = [];
  const parents = new Map<NodeId, NodeId>();
  for (const { id, children } of nodes.values()) {
    for (const child of children) {
      const knownParent = parents.get(child);
      if (!nodes.has(child)) {
        issues.push({ code: 'missing-node', message: 'A child does not exist.', nodeId: child });
      } else if (child === rootId) {
        issues.push({ code: 'root-has-parent', message: 'The root is a child.', nodeId: child });
      } else if (knownParent === undefined) {
        parents.set(child, id);
      } else if (knownParent === id) {
        issues.push({
          code: 'duplicate-child',
          message: 'A child is listed twice by its parent.',
          nodeId: child,
        });
      } else {
        issues.push({
          code: 'multiple-parents',
          message: 'A node has two parents.',
          nodeId: child,
        });
      }
    }
  }

  // Whatever is reachable neither from the root nor from an orphan is in or below a cycle.
  const reached = new Set<NodeId>();
  const reach = (start: NodeId) => {
    const pending = [start];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      if (reached.has(next)) continue;
      reached.add(next);
      for (const child of nodes.get(next)?.children ?? []) pending.push(child);
    }
  };
  reach(rootId);
  for (const id of nodes.keys()) {
    if (id === rootId || parents.has(id)) continue;
    issues.push({ code: 'orphan-node', message: 'A node has no parent.', nodeId: id });
    reach(id);
  }
  for (const id of nodes.keys()) {
    if (!reached.has(id)) {
      issues.push({ code: 'cycle', message: 'A node is in or below a cycle.', nodeId: id });
    }
  }

  return issues.length > 0
    ? { issues }
    : { snapshot: new DocumentSnapshot(header, nodes, parents) };
}
