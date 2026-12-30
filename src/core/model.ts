import type { JsonObject } from './json.ts';

export type NodeId = string;

/** One idea. Records are frozen; an edit replaces the record. */
export interface IdeaNode {
  readonly id: NodeId;
  readonly title: string;
  /** Absent and empty notes are different values, and both are preserved. */
  readonly notes?: string;
  readonly metadata?: JsonObject;
  /** The only record of the hierarchy, in sibling order. */
  readonly children: readonly NodeId[];
}

/** A branch as plain data. */
export interface BranchData {
  readonly rootId: NodeId;
  readonly nodes: Readonly<Record<NodeId, IdeaNode>>;
}

/** A whole document as plain data, for loading, saving and conversion. */
export interface DocumentData extends BranchData {
  readonly documentId: string;
  /** Saved appearance settings. The core keeps them but does not interpret them. */
  readonly presentation?: JsonObject;
}
