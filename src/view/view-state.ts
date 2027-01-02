import {
  preorder,
  Publisher,
  sameReference,
  type DocumentEvent,
  type DocumentSession,
  type DocumentSnapshot,
  type NodeId,
  type Reference,
} from '../core/index.ts';
import type { Camera } from './camera.ts';
import { Filtered, type NodeFilter } from './filtered.ts';

export type ViewChange = 'camera' | 'selection' | 'collapse' | 'filter';

/**
 * What one view shows of a document: camera, selection, collapsed branches and filter. None of it is
 * part of the document or its history. Selected nodes are always visible, never inside a collapsed
 * branch or left out by the filter. One of them is the active node, where keyboard navigation
 * continues. Instead of nodes, one reference can be selected.
 */
export class ViewState {
  readonly #publisher = new Publisher<ViewChange>();
  readonly #unsubscribe: () => void;
  #collapsed = new Set<NodeId>();
  #filtered: Filtered | undefined;
  #document: DocumentSnapshot;
  /** In the order of selection; the active node is the last one. */
  #selected: readonly NodeId[];
  #reference: Reference | undefined;
  #camera: Camera = Object.freeze({ x: 0, y: 0, scale: 1 });

  constructor(session: Pick<DocumentSession, 'document' | 'subscribe'>) {
    this.#document = session.document;
    this.#selected = Object.freeze([this.#document.rootId]);
    this.#unsubscribe = session.subscribe((event) => this.#follow(event));
  }

  /** The document that the selection and collapsed branches refer to. */
  get document(): DocumentSnapshot {
    return this.#document;
  }

  get camera(): Camera {
    return this.#camera;
  }

  /** Throws a `RangeError` when nothing could be shown with this camera. */
  setCamera({ x, y, scale }: Camera): void {
    if (![x, y, scale].every(Number.isFinite) || scale <= 0) {
      throw new RangeError('A camera needs finite numbers and a scale above 0.');
    }
    // A copy, because the caller could change its own object unnoticed.
    this.#camera = Object.freeze({ x, y, scale });
    this.#publisher.publish('camera');
  }

  get selectedIds(): readonly NodeId[] {
    return this.#selected;
  }

  /** The node selected last; undefined when nothing is selected. */
  get activeId(): NodeId | undefined {
    return this.#selected.at(-1);
  }

  /** Undefined when nodes or nothing are selected. */
  get selectedReference(): Reference | undefined {
    return this.#reference;
  }

  /**
   * Selects exactly these nodes and expands the branches around them. The last one becomes the
   * active node. Unknown IDs are ignored.
   */
  select(...ids: readonly NodeId[]): void {
    const known = [...new Set(ids)].filter((id) => this.#document.get(id));
    if (ids.length > 0 && known.length === 0) return;
    this.#reveal(known);
    this.#setSelected(known);
  }

  /** Selects the reference between two nodes, if there is one, and expands the branches around it. */
  selectReference(a: NodeId, b: NodeId): void {
    const reference = this.#document.referenceBetween(a, b);
    if (!reference) return;
    this.#reveal([a, b]);
    this.#setSelected([], reference);
  }

  /** Adds a node to the selection as the active one. */
  addToSelection(id: NodeId): void {
    if (this.#document.get(id)) this.select(...this.#selected.filter((other) => other !== id), id);
  }

  toggleSelected(id: NodeId): void {
    if (this.#selected.includes(id)) this.select(...this.#selected.filter((other) => other !== id));
    else this.addToSelection(id);
  }

  /** Whether the node has children of which none is visible, also because of the filter. */
  isCollapsed(id: NodeId): boolean {
    return this.#hasChildren(id) && this.visibleChildrenOf(id).length === 0;
  }

  /**
   * Nodes without children cannot be collapsed. Expanding shows all children of a node when the
   * filter would leave all of them out.
   */
  setCollapsed(id: NodeId, collapsed: boolean): void {
    if (collapsed === this.isCollapsed(id)) return;
    if (collapsed) {
      if (!this.#hasChildren(id)) return;
      this.#collapsed.add(id);
      this.#leaveCollapsed();
    } else {
      this.#collapsed.delete(id);
      if (this.isCollapsed(id)) this.#filtered?.keep(this.#document.get(id)?.children ?? []);
    }
    this.#publisher.publish('collapse');
  }

  /** The branches that were collapsed, also those inside of others, but not what a filter hides. */
  get collapsedIds(): ReadonlySet<NodeId> {
    return this.#collapsed;
  }

  /** Collapses exactly these branches and expands all others. Nodes without children do not count. */
  collapseOnly(ids: Iterable<NodeId>): void {
    const collapsed = new Set([...ids].filter((id) => this.#childrenLeftOf(id).length > 0));
    const isSame = [...collapsed].every((id) => this.#collapsed.has(id));
    if (isSame && collapsed.size === this.#collapsed.size) return;
    this.#collapsed = collapsed;
    this.#leaveCollapsed();
    this.#publisher.publish('collapse');
  }

  visibleChildrenOf(id: NodeId): readonly NodeId[] {
    return this.#collapsed.has(id) ? [] : this.#childrenLeftOf(id);
  }

  /** How many nodes below this one are not visible, because of collapsed branches or the filter. */
  hiddenCountOf(id: NodeId): number {
    const visible = preorder(id, (above) => this.visibleChildrenOf(above));
    return this.#document.descendantsOf(id).length - (visible.length - 1);
  }

  get isFiltered(): boolean {
    return this.#filtered !== undefined;
  }

  /**
   * Shows only the nodes that the filter chooses and the way to them from the root, or everything
   * when called without one. Collapsed branches do not hide them: a filtered view starts expanded,
   * and the branches are as before when the filter ends. What is selected later stays visible, so a
   * new node does not disappear. Loading a document ends the filter.
   */
  setFilter(filter?: NodeFilter): void {
    if (!filter && !this.#filtered) return;
    const collapsedBefore = this.#filtered?.collapsedBefore ?? this.#collapsed;
    this.#filtered = filter && new Filtered(filter, this.#document, collapsedBefore);
    this.#collapsed = filter ? new Set() : collapsedBefore;
    // First, so that whoever listens never sees a selected node that is hidden.
    if (this.#filtered) this.#selectShown(this.#filtered);
    else this.#reveal([...this.#selected, ...endsOf(this.#reference)]);
    this.#publisher.publish('filter');
  }

  /** Whether the filter did not choose this node, which is only on the way to others. */
  isOnTheWay(id: NodeId): boolean {
    return this.#filtered?.isOnTheWay(id) ?? false;
  }

  /** Returns a function that ends the subscription. */
  subscribe(listener: (change: ViewChange) => void): () => void {
    return this.#publisher.subscribe(listener);
  }

  /** Stops following the document. */
  dispose(): void {
    this.#unsubscribe();
  }

  #follow(event: DocumentEvent): void {
    this.#document = event.document;
    if (event.type === 'load') {
      const wasFiltered = this.isFiltered;
      this.#filtered = undefined;
      this.#collapsed.clear();
      this.#setSelected([event.document.rootId]);
      if (wasFiltered) this.#publisher.publish('filter');
      return;
    }
    this.#filtered?.update(event.document);
    for (const collapsed of [this.#collapsed, this.#filtered?.collapsedBefore]) {
      for (const id of collapsed ?? []) if (!this.#hasChildren(id)) collapsed?.delete(id);
    }
    if (this.#reference) return this.#followReference(this.#reference);
    const activeId = this.activeId;
    if (activeId === undefined) return;
    const remaining = this.#selected.filter((id) => event.document.get(id));
    if (remaining.length > 0) {
      this.select(...remaining);
    } else {
      // When everything selected is gone, the closest remaining ancestor takes over.
      const ancestors = event.previousDocument.ancestorsOf(activeId);
      this.select(ancestors.find((id) => event.document.get(id)) ?? event.document.rootId);
    }
  }

  /** A reference that is gone leaves the selection to the idea where it started. */
  #followReference({ fromId, toId }: Reference): void {
    if (this.#document.referenceBetween(fromId, toId)) return this.selectReference(fromId, toId);
    this.select([fromId, toId].find((id) => this.#document.get(id)) ?? this.#document.rootId);
  }

  /** When the filter leaves out what is selected, the closest visible ancestor takes over. */
  #selectShown(filtered: Filtered): void {
    const reference = this.#reference;
    if (reference) {
      if (!endsOf(reference).every((id) => filtered.shows(id))) this.select();
      return;
    }
    const shown = this.#selected.map(
      (id) =>
        [id, ...this.#document.ancestorsOf(id)].find((near) => filtered.shows(near)) as NodeId,
    );
    this.#setSelected([...new Set(shown)]);
  }

  /** The top node of a collapsed branch takes over for what is selected inside. */
  #leaveCollapsed(): void {
    const topOf = (id: NodeId) =>
      this.#document.ancestorsOf(id).findLast((above) => this.#collapsed.has(above));
    const selected = this.#reference ? endsOf(this.#reference) : this.#selected;
    const tops = new Set(selected.map(topOf).filter((id) => id !== undefined));
    if (tops.size === 0) return;
    const visible = this.#selected.filter((id) => !topOf(id) && !tops.has(id));
    this.#setSelected([...visible, ...tops]);
  }

  #reveal(ids: readonly NodeId[]): void {
    let expanded = this.#filtered?.keep(ids) ?? false;
    for (const ancestor of ids.flatMap((id) => this.#document.ancestorsOf(id))) {
      expanded = this.#collapsed.delete(ancestor) || expanded;
    }
    if (expanded) this.#publisher.publish('collapse');
  }

  #setSelected(ids: readonly NodeId[], reference?: Reference): void {
    const { length } = this.#selected;
    const isSame = ids.length === length && ids.every((id, i) => id === this.#selected[i]);
    if (isSame && sameReference(reference, this.#reference)) return;
    // Frozen, because callers get them and must not change them unnoticed.
    this.#reference = reference && Object.freeze(reference);
    this.#selected = Object.freeze([...ids]);
    this.#publisher.publish('selection');
  }

  /** The children that the filter leaves, also those of a collapsed branch. */
  #childrenLeftOf(id: NodeId): readonly NodeId[] {
    const children = this.#document.get(id)?.children ?? [];
    return this.#filtered ? children.filter((child) => this.#filtered?.shows(child)) : children;
  }

  #hasChildren(id: NodeId): boolean {
    return (this.#document.get(id)?.children.length ?? 0) > 0;
  }
}

function endsOf(reference: Reference | undefined): readonly NodeId[] {
  return reference ? [reference.fromId, reference.toId] : [];
}
