import {
  Publisher,
  type DocumentEvent,
  type DocumentSession,
  type DocumentSnapshot,
  type NodeId,
} from '../core/index.ts';
import type { Camera } from './camera.ts';

export type ViewChange = 'camera' | 'selection' | 'collapse';

/**
 * What one view shows of a document: camera, selection and collapsed branches. None of it is part
 * of the document or its history. The selected node is always visible, never inside a collapsed
 * branch.
 */
export class ViewState {
  readonly #publisher = new Publisher<ViewChange>((error) => void Promise.reject(error as Error));
  readonly #unsubscribe: () => void;
  readonly #collapsed = new Set<NodeId>();
  #document: DocumentSnapshot;
  #selectedId: NodeId | undefined;
  #camera: Camera = { x: 0, y: 0, scale: 1 };

  constructor(session: Pick<DocumentSession, 'document' | 'subscribe'>) {
    this.#document = session.document;
    this.#selectedId = this.#document.rootId;
    this.#unsubscribe = session.subscribe((event) => this.#follow(event));
  }

  /** The document that the selection and collapsed branches refer to. */
  get document(): DocumentSnapshot {
    return this.#document;
  }

  get camera(): Camera {
    return this.#camera;
  }

  setCamera(camera: Camera): void {
    this.#camera = camera;
    this.#publisher.publish('camera');
  }

  get selectedId(): NodeId | undefined {
    return this.#selectedId;
  }

  /** Selects a node and expands the branches around it. Unknown IDs are ignored. */
  select(id: NodeId | undefined): void {
    if (id !== undefined && !this.#document.get(id)) return;
    if (id !== undefined) this.#reveal(id);
    this.#setSelected(id);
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
      const selected = this.#selectedId;
      if (selected !== undefined && this.#document.ancestorsOf(selected).includes(id)) {
        this.#setSelected(id);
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
      this.#setSelected(event.document.rootId);
      return;
    }
    for (const id of this.#collapsed) if (!this.#hasChildren(id)) this.#collapsed.delete(id);
    if (this.#selectedId === undefined) return;
    // When the selected node is gone, its closest remaining ancestor takes over.
    const candidates = [this.#selectedId, ...event.previousDocument.ancestorsOf(this.#selectedId)];
    this.select(candidates.find((id) => event.document.get(id)));
  }

  #reveal(id: NodeId): void {
    let expanded = false;
    for (const ancestor of this.#document.ancestorsOf(id)) {
      expanded = this.#collapsed.delete(ancestor) || expanded;
    }
    if (expanded) this.#publisher.publish('collapse');
  }

  #setSelected(id: NodeId | undefined): void {
    if (id === this.#selectedId) return;
    this.#selectedId = id;
    this.#publisher.publish('selection');
  }

  #hasChildren(id: NodeId): boolean {
    return (this.#document.get(id)?.children.length ?? 0) > 0;
  }
}
