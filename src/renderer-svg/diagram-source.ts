import type { DocumentSnapshot, NodeId } from '../core/index.ts';

/** What the diagram needs to know about the view it shows. */
export interface DiagramSource {
  readonly document: DocumentSnapshot;
  isCollapsed(id: NodeId): boolean;
  visibleChildrenOf(id: NodeId): readonly NodeId[];
  /** Whether the node is shown only because of others, and therefore paler. */
  isOnTheWay(id: NodeId): boolean;
}
