import {
  Publisher,
  sameReference,
  type DocumentEvent,
  type DocumentSession,
  type DocumentSnapshot,
  type NodeId,
  type Reference,
} from '../core/index.ts';
import type { Camera } from './camera.ts';

export type ViewChange = 'camera' | 'selection' | 'collapse';

/**
 * What one view shows of a document: camera, selection and collapsed branches. None of it is part
 * of the document or its history. Selected nodes are always visible, never inside a collapsed
 * branch. One of them is the active node, where keyboard navigation continues. Instead of nodes, one
 * reference can be selected.
 */
export class ViewState {
  readonly #publisher = new Publisher<ViewChange>();
  readonly #unsubscribe: () => void;
  readonly #collapsed = new Set<NodeId>();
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

  isCollapsed(id: NodeId): boolean {
    return this.#collapsed.has(id);
  }

  /** Nodes without children cannot be collapsed. */
  setCollapsed(id: NodeId, collapsed: boolean): void {
    if (collapsed === this.#collapsed.has(id)) return;
    if (collapsed) {
      if (!this.#hasChildren(id)) return;
      this.#collapsed.add(id);
      const hidden = (other: NodeId) => this.#document.ancestorsOf(other).includes(id);
      const visible = this.#selected.filter((other) => !hidden(other));
      if (visible.length < this.#selected.length) {
        this.#setSelected([...visible.filter((other) => other !== id), id]);
      }
      const reference = this.#reference;
      if (reference && (hidden(reference.fromId) || hidden(reference.toId))) {
        this.#setSelected([id]);
      }
    } else {
      this.#collapsed.delete(id);
    }
    this.#publisher.publish('collapse');
  }

  visibleChildrenOf(id: NodeId): readonly NodeId[] {
    return this.#collapsed.has(id) ? [] : (this.#document.get(id)?.children ?? []);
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
      this.#collapsed.clear();
      this.#setSelected([event.document.rootId]);
      return;
    }
    for (const id of this.#collapsed) if (!this.#hasChildren(id)) this.#collapsed.delete(id);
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

  #reveal(ids: readonly NodeId[]): void {
    let expanded = false;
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

  #hasChildren(id: NodeId): boolean {
    return (this.#document.get(id)?.children.length ?? 0) > 0;
  }
}
