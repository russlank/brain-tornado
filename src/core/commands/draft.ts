import { createNode, type IdeaNode, type NodeId } from '../model/node.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';
import { branchIds, type NodeLookup, type ParentLookup } from '../model/tree.ts';
import { isEffective, type NodeChange } from './changes.ts';

/**
 * Uncommitted changes on top of a snapshot. Its methods keep child lists and parents consistent;
 * checking whether an edit is allowed is the caller's task. Dropping the draft discards everything.
 */
export class Draft implements NodeLookup, ParentLookup {
  readonly #base: DocumentSnapshot;
  // null marks a removed node, or a node that has no parent at the moment.
  readonly #nodes = new Map<NodeId, IdeaNode | null>();
  readonly #parents = new Map<NodeId, NodeId | null>();
  /** Staged nodes from which references start. */
  readonly #referring = new Set<NodeId>();
  #size: number;

  constructor(base: DocumentSnapshot) {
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

  /** Adds or replaces a node and makes it the parent of the children it lists. */
  put(node: IdeaNode): void {
    if (!this.get(node.id)) this.#size += 1;
    this.#nodes.set(node.id, createNode(node));
    if (node.references?.length) this.#referring.add(node.id);
    for (const child of node.children) this.#parents.set(child, node.id);
  }

  /** Makes a node the child of an existing parent at the given position. */
  attach(id: NodeId, parentId: NodeId, index: number): void {
    const parent = this.#existing(parentId);
    this.put({ ...parent, children: parent.children.toSpliced(index, 0, id) });
  }

  /** Takes a node, with everything below it, out of its parent's child list. */
  detach(id: NodeId): void {
    const parentId = this.parentOf(id);
    if (parentId === undefined) return;
    const parent = this.#existing(parentId);
    this.put({ ...parent, children: parent.children.filter((child) => child !== id) });
    this.#parents.set(id, null);
  }

  /** Detaches a branch and removes all its nodes, with the references that lead to them. */
  removeBranch(branchId: NodeId): void {
    this.detach(branchId);
    const ids = new Set(branchIds(this, branchId));
    const referring = new Set(this.#referring);
    for (const id of ids) for (const from of this.#base.referrersOf(id)) referring.add(from);
    for (const id of referring) {
      const node = this.get(id);
      if (ids.has(id) || !node?.references?.some(({ toId }) => ids.has(toId))) continue;
      this.put({ ...node, references: node.references.filter(({ toId }) => !ids.has(toId)) });
    }
    for (const id of ids) {
      this.#nodes.set(id, null);
      this.#parents.set(id, null);
      this.#referring.delete(id);
      this.#size -= 1;
    }
  }

  /**
   * The net effect: nodes that ended up as they started are left out. The result is frozen because
   * the undo history and event listeners share it.
   */
  changes(): readonly NodeChange[] {
    const changes = [...this.#nodes.keys()]
      .map((nodeId) => ({ nodeId, before: this.#base.get(nodeId), after: this.get(nodeId) }))
      .filter(isEffective)
      .map((change) => Object.freeze(change));
    return Object.freeze(changes);
  }

  #existing(id: NodeId): IdeaNode {
    const node = this.get(id);
    if (!node) throw new Error(`Unknown node in draft: ${id}`);
    return node;
  }
}
