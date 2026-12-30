import type { JsonObject } from './json.ts';
import type { DocumentData, IdeaNode, NodeId } from './node.ts';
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

  /** IDs below a node, each parent before its children, in sibling order. */
  descendantsOf(id: NodeId): NodeId[] {
    return branchIds(this, id).slice(1);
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
    const nodes: Record<NodeId, IdeaNode> = {};
    for (const id of branchIds(this, this.rootId)) nodes[id] = this.get(id) as IdeaNode;
    return { ...this.#properties, rootId: this.rootId, nodes };
  }
}
