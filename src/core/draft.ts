import { jsonEqual } from './json.ts';
import type { IdeaNode, NodeId } from './model.ts';
import { buildSnapshot, type DocumentSnapshot, type NodeSource } from './snapshot.ts';

/** One node before and after a change. `before` is absent for new nodes, `after` for removed ones. */
export interface NodeChange {
  readonly nodeId: NodeId;
  readonly before: IdeaNode | undefined;
  readonly after: IdeaNode | undefined;
}

/** Uncommitted changes on top of a snapshot. Dropping the draft discards them. */
export class Draft implements NodeSource {
  readonly rootId: NodeId;
  readonly #base: DocumentSnapshot;
  // null marks a removed node, or a node without a parent.
  readonly #nodes = new Map<NodeId, IdeaNode | null>();
  readonly #parents = new Map<NodeId, NodeId | null>();
  #size: number;

  constructor(base: DocumentSnapshot) {
    this.rootId = base.rootId;
    this.#base = base;
    this.#size = base.size;
  }

  get size(): number {
    return this.#size;
  }

  get(id: NodeId): IdeaNode | undefined {
    const staged = this.#nodes.get(id);
    return staged === undefined ? this.#base.get(id) : (staged ?? undefined);
  }

  parentOf(id: NodeId): NodeId | undefined {
    const staged = this.#parents.get(id);
    return staged === undefined ? this.#base.parentOf(id) : (staged ?? undefined);
  }

  /** Adds or replaces a node without linking it to a parent. */
  put(node: IdeaNode): void {
    if (!this.get(node.id)) this.#size += 1;
    this.#nodes.set(node.id, node);
  }

  remove(id: NodeId): void {
    if (this.get(id)) this.#size -= 1;
    this.#nodes.set(id, null);
    this.#parents.set(id, null);
  }

  setParent(id: NodeId, parentId: NodeId): void {
    this.#parents.set(id, parentId);
  }

  /** The net effect: nodes that ended up as they started are left out. */
  changes(): NodeChange[] {
    const result: NodeChange[] = [];
    for (const nodeId of this.#nodes.keys()) {
      const before = this.#base.get(nodeId);
      const after = this.get(nodeId);
      if (!sameNode(before, after)) result.push({ nodeId, before, after });
    }
    return result;
  }
}

/** Produces the document after the changes, or before them when `direction` is `reverse`. */
export function applyChanges(
  document: DocumentSnapshot,
  changes: readonly NodeChange[],
  direction: 'forward' | 'reverse',
): DocumentSnapshot {
  const nodes = document.copyNodes();
  for (const { nodeId, before, after } of changes) {
    const node = direction === 'forward' ? after : before;
    if (node) nodes.set(nodeId, node);
    else nodes.delete(nodeId);
  }
  const { documentId, rootId, presentation } = document;
  const { snapshot, issues } = buildSnapshot(
    { documentId, rootId, ...(presentation && { presentation }) },
    nodes,
  );
  // Commands check their input, so this is a fault in the engine and not a user error.
  if (!snapshot) throw new Error(`Change would break the document: ${JSON.stringify(issues)}`);
  return snapshot;
}

function sameNode(a: IdeaNode | undefined, b: IdeaNode | undefined): boolean {
  if (a === b) return true;
  return (
    a !== undefined &&
    b !== undefined &&
    a.title === b.title &&
    a.notes === b.notes &&
    jsonEqual(a.metadata, b.metadata) &&
    a.children.length === b.children.length &&
    a.children.every((child, index) => child === b.children[index])
  );
}
