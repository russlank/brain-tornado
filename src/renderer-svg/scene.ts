import type { DocumentSnapshot, IdeaNode, NodeId } from '../core/index.ts';
import { boundsOf, type Rect } from '../geometry/index.ts';
import { layoutTree, type Edge, type TreeLayout } from '../layout/index.ts';
import { BRANCH_COLORS, LABEL_BOX } from './style.ts';
import { CardSizer } from './card.ts';
import { createCanvasMeasure, TextSizer } from './text-sizer.ts';
import {
  boundsOfReferences,
  visibleReferencesOf,
  type VisibleReference,
} from './visible-references.ts';

/** What the diagram needs to know about the view it shows. */
export interface DiagramSource {
  readonly document: DocumentSnapshot;
  isCollapsed(id: NodeId): boolean;
  visibleChildrenOf(id: NodeId): readonly NodeId[];
  /** Whether the node is shown only because of others, and therefore paler. */
  isOnTheWay(id: NodeId): boolean;
}

/** Measures all texts of a diagram. */
export interface Sizers {
  readonly cards: CardSizer;
  readonly labels: TextSizer;
}

/** Create new ones when a font has loaded; see `createCanvasMeasure`. */
export function createSizers(fontFamily: string): Sizers {
  return {
    cards: new CardSizer(fontFamily),
    labels: new TextSizer(createCanvasMeasure(fontFamily, LABEL_BOX.fontSize), LABEL_BOX),
  };
}

/** Where everything is. The live diagram and exported files are both drawn from this. */
export interface Scene {
  readonly layout: TreeLayout;
  readonly places: ReadonlyMap<NodeId, Place>;
  /** They follow the layout and do not influence it. */
  readonly references: ReadonlyMap<string, VisibleReference>;
  /** Around everything that is drawn. */
  readonly bounds: Rect;
}

export function createScene(source: DiagramSource, { cards, labels }: Sizers): Scene {
  const { document } = source;
  labels.startPass();
  const layout = layoutTree({
    rootId: document.rootId,
    childrenOf: (id) => source.visibleChildrenOf(id),
    sizeOf: (id) => cards.cardOf(document.get(id) as IdeaNode).size,
  });
  const references = visibleReferencesOf(source, layout, labels);
  return {
    layout,
    places: placesOf(document, layout.edges),
    references,
    bounds: boundsOf([layout.bounds, ...boundsOfReferences(references.values())]),
  };
}

export interface Place {
  readonly level: number;
  readonly position: number;
  readonly siblingCount: number;
  /** Number of the main branch, which gives it its color; undefined for the root. */
  readonly branch: number | undefined;
}

/**
 * Position of every node among the visible ones. Each main branch passes its color on, which does not
 * change when a filter hides others.
 */
function placesOf(document: DocumentSnapshot, edges: readonly Edge[]): Map<NodeId, Place> {
  const { rootId } = document;
  const mainBranches = new Map(document.get(rootId)?.children.map((id, index) => [id, index]));
  const siblingCounts = new Map<NodeId, number>();
  for (const { parentId } of edges) {
    siblingCounts.set(parentId, (siblingCounts.get(parentId) ?? 0) + 1);
  }
  const places = new Map<NodeId, Place>([
    [rootId, { level: 1, position: 1, siblingCount: 1, branch: undefined }],
  ]);
  const placed = new Map<NodeId, number>();
  // Edges are listed from the root outwards, so a parent's place is always known.
  for (const { parentId, childId } of edges) {
    const parent = places.get(parentId) as Place;
    const position = (placed.get(parentId) ?? 0) + 1;
    placed.set(parentId, position);
    places.set(childId, {
      level: parent.level + 1,
      position,
      siblingCount: siblingCounts.get(parentId) as number,
      branch: parent.branch ?? (mainBranches.get(childId) ?? 0) % BRANCH_COLORS,
    });
  }
  return places;
}
