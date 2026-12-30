import type { JsonObject } from '../model/json.ts';
import type { BranchData, NodeId } from '../model/node.ts';

/** Content of a new idea. */
export interface NewNode {
  /** Give an ID to refer to the node later in the same batch; otherwise one is generated. */
  readonly id?: NodeId;
  readonly title: string;
  readonly notes?: string;
  readonly metadata?: JsonObject;
}

/** Fields that are left out stay unchanged; null removes a field. */
export interface NodeUpdate {
  readonly title?: string;
  readonly notes?: string | null;
  /** Replaces all metadata of the node. */
  readonly metadata?: JsonObject | null;
}

/**
 * One edit. Every `index` is the position that the node has among its siblings *after* the
 * command. Leaving it out means the last position.
 */
export type SingleCommand =
  | {
      readonly type: 'add-child';
      readonly parentId: NodeId;
      readonly index?: number;
      readonly node: NewNode;
    }
  | {
      readonly type: 'insert-sibling';
      readonly siblingId: NodeId;
      readonly position: 'before' | 'after';
      readonly node: NewNode;
    }
  | { readonly type: 'update-node'; readonly nodeId: NodeId; readonly changes: NodeUpdate }
  | { readonly type: 'delete-branch'; readonly nodeId: NodeId }
  | {
      readonly type: 'move-branch';
      readonly nodeId: NodeId;
      readonly parentId: NodeId;
      readonly index?: number;
    }
  /**
   * Moves several branches next to each other, in the given order; `index` is that of the first.
   * No branch may contain another one.
   */
  | {
      readonly type: 'move-branches';
      readonly nodeIds: readonly NodeId[];
      readonly parentId: NodeId;
      readonly index?: number;
    }
  | { readonly type: 'reorder'; readonly nodeId: NodeId; readonly index: number }
  /** Inserts a copy of the branch with new IDs. */
  | {
      readonly type: 'insert-branch';
      readonly parentId: NodeId;
      readonly index?: number;
      readonly branch: BranchData;
    }
  /** Inserts a copy with new IDs directly after the original. */
  | { readonly type: 'duplicate-branch'; readonly nodeId: NodeId };

export type DocumentCommand =
  | SingleCommand
  /** Runs all commands as one edit, or none of them. Each sees the effects of those before it. */
  | { readonly type: 'batch'; readonly commands: readonly SingleCommand[] };
