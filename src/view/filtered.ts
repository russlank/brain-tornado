import type { DocumentSnapshot, NodeId } from '../core/index.ts';

/** Chooses the nodes that a filtered view shows. Called again after each change of the document. */
export type NodeFilter = (document: DocumentSnapshot) => ReadonlySet<NodeId>;

/** What a filter leaves of a document: the nodes it chooses, and the way to them from the root. */
export class Filtered {
  /** To go back to when the filter ends. */
  readonly collapsedBefore: Set<NodeId>;
  readonly #filter: NodeFilter;
  #document: DocumentSnapshot;
  #chosen: ReadonlySet<NodeId>;
  /** What the user wants to see besides. */
  readonly #kept = new Set<NodeId>();
  #shown: ReadonlySet<NodeId>;

  constructor(filter: NodeFilter, document: DocumentSnapshot, collapsedBefore: Set<NodeId>) {
    this.collapsedBefore = collapsedBefore;
    this.#filter = filter;
    this.#document = document;
    this.#chosen = filter(document);
    this.#shown = this.#withTheWay();
  }

  shows(id: NodeId): boolean {
    return this.#shown.has(id);
  }

  isOnTheWay(id: NodeId): boolean {
    return this.#shown.has(id) && !this.#chosen.has(id) && !this.#kept.has(id);
  }

  /** Returns whether more is shown than before. */
  keep(ids: readonly NodeId[]): boolean {
    const hidden = ids.filter((id) => !this.#shown.has(id));
    if (hidden.length === 0) return false;
    for (const id of hidden) this.#kept.add(id);
    this.#shown = this.#withTheWay();
    return true;
  }

  update(document: DocumentSnapshot): void {
    this.#document = document;
    this.#chosen = this.#filter(document);
    this.#shown = this.#withTheWay();
  }

  #withTheWay(): ReadonlySet<NodeId> {
    return this.#document.withAncestors([...this.#chosen, ...this.#kept]);
  }
}
