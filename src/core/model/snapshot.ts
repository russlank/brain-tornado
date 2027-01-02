import type { JsonObject } from './json.ts';
import {
  createNode,
  type BranchesData,
  type DocumentData,
  type IdeaNode,
  type NodeId,
} from './node.ts';
import { mapReferences, referenceTo, type Reference } from './references.ts';
import { branchIds, type NodeLookup, type ParentLookup, type Tree } from './tree.ts';

/** What a document has besides its tree. */
export interface DocumentProperties {
  readonly documentId: string;
  readonly presentation?: JsonObject;
}

/** An immutable, valid document. Every committed change produces a new one. */
export class DocumentSnapshot implements NodeLookup, ParentLookup {
  readonly #properties: DocumentProperties;
  readonly #tree: Tree;

  constructor(properties: DocumentProperties, tree: Tree) {
    this.#properties = properties;
    this.#tree = tree;
  }

  get documentId(): string {
    return this.#properties.documentId;
  }

  get presentation(): JsonObject | undefined {
    return this.#properties.presentation;
  }

  get rootId(): NodeId {
    return this.#tree.rootId;
  }

  /** Number of nodes. */
  get size(): number {
    return this.#tree.nodes.size;
  }

  get(id: NodeId): IdeaNode | undefined {
    return this.#tree.nodes.get(id);
  }

  parentOf(id: NodeId): NodeId | undefined {
    return this.#tree.parents.get(id);
  }

  /** Child nodes in sibling order; empty for unknown IDs. */
  childrenOf(id: NodeId): IdeaNode[] {
    return (this.get(id)?.children ?? []).map((child) => this.get(child) as IdeaNode);
  }

  /** IDs from the parent up to the root. */
  ancestorsOf(id: NodeId): NodeId[] {
    const result: NodeId[] = [];
    for (let up = this.parentOf(id); up !== undefined; up = this.parentOf(up)) result.push(up);
    return result;
  }

  /** These nodes together with everything that leads to them from the root. */
  withAncestors(ids: Iterable<NodeId>): Set<NodeId> {
    const result = new Set([this.rootId]);
    for (const id of ids) {
      for (let up = this.get(id)?.id; up !== undefined && !result.has(up); up = this.parentOf(up)) {
        result.add(up);
      }
    }
    return result;
  }

  /** All IDs, from top to bottom as in an outline. */
  readingOrder(): NodeId[] {
    return branchIds(this, this.rootId);
  }

  /** IDs below a node, each parent before its children, in sibling order. */
  descendantsOf(id: NodeId): NodeId[] {
    return branchIds(this, id).slice(1);
  }

  /**
   * Reduces a selection to the branches that contain all of it: nodes below another given node are
   * left out. The result is in reading order; unknown IDs are ignored.
   */
  topmostOf(ids: Iterable<NodeId>): NodeId[] {
    const wanted = new Set(ids);
    const isCovered = (id: NodeId) => this.ancestorsOf(id).some((above) => wanted.has(above));
    return this.readingOrder().filter((id) => wanted.has(id) && !isCovered(id));
  }

  /** The ideas whose references lead to this one. */
  referrersOf(id: NodeId): NodeId[] {
    return [...(this.#tree.referrers.get(id) ?? [])];
  }

  /** The references that start or end at a node, those that start there first. */
  referencesOf(id: NodeId): Reference[] {
    const starting = (this.get(id)?.references ?? []).map((own) => ({ fromId: id, ...own }));
    const ending = this.referrersOf(id).map((fromId) => this.referenceBetween(fromId, id));
    return [...starting, ...(ending as Reference[])];
  }

  /** The reference that connects two nodes, whichever of them it starts at. */
  referenceBetween(a: NodeId, b: NodeId): Reference | undefined {
    const forward = referenceTo(this.get(a), b);
    if (forward) return { fromId: a, ...forward };
    const backward = referenceTo(this.get(b), a);
    return backward && { fromId: b, ...backward };
  }

  get hasReferences(): boolean {
    return this.#tree.referrers.size > 0;
  }

  /** All references, in the reading order of the ideas where they start. */
  references(): Reference[] {
    // Most documents have none, and this is asked whenever the diagram is drawn.
    if (!this.hasReferences) return [];
    return this.readingOrder().flatMap((fromId) =>
      (this.get(fromId)?.references ?? []).map((reference) => ({ fromId, ...reference })),
    );
  }

  /** All nodes, in no particular order. */
  nodes(): Iterable<IdeaNode> {
    return this.#tree.nodes.values();
  }

  /** The same document with another tree. */
  withTree(tree: Tree): DocumentSnapshot {
    return new DocumentSnapshot(this.#properties, tree);
  }

  /** A plain copy. Nodes are listed in tree order, so equal documents give equal output. */
  toData(): DocumentData {
    const { rootId } = this;
    return { ...this.#properties, rootId, nodes: this.#copyBranches([rootId]) };
  }

  /**
   * A plain copy of the branches that contain all given nodes, as in `topmostOf`. References between
   * any of the copied nodes are kept, and those that lead to other nodes are left out.
   */
  branchesData(ids: Iterable<NodeId>): BranchesData {
    const rootIds = this.topmostOf(ids);
    return { rootIds, nodes: this.#copyBranches(rootIds) };
  }

  #copyBranches(rootIds: readonly NodeId[]): Record<NodeId, IdeaNode> {
    const nodes: Record<NodeId, IdeaNode> = {};
    const ids = new Set(rootIds.flatMap((id) => branchIds(this, id)));
    for (const next of ids) {
      const node = this.get(next) as IdeaNode;
      const isInside = node.references?.every(({ toId }) => ids.has(toId)) ?? true;
      const inside = (toId: NodeId) => (ids.has(toId) ? toId : undefined);
      nodes[next] = isInside
        ? node
        : createNode({ ...node, references: mapReferences(node.references, inside) });
    }
    return nodes;
  }
}
