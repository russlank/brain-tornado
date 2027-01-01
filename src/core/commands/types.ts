import type { NodeChange } from './changes.ts';
import type { JsonObject } from '../model/json.ts';
import type { Arrows, BranchesData, NodeId } from '../model/node.ts';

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
  /**
   * Connects two ideas beside the hierarchy, or changes the reference that connects them already,
   * whichever way it leads. Without a label, a known reference keeps the one it has; an empty label
   * removes it.
   */
  | {
      readonly type: 'set-reference';
      readonly fromId: NodeId;
      readonly toId: NodeId;
      readonly arrows: Arrows;
      readonly label?: string;
    }
  /** Removes the reference between two ideas, whichever way it leads. */
  | { readonly type: 'remove-reference'; readonly fromId: NodeId; readonly toId: NodeId }
  /**
   * Inserts copies of the branches with new IDs next to each other; `index` is that of the first.
   * References between any of the copied ideas are copied too.
   */
  | {
      readonly type: 'insert-branches';
      readonly parentId: NodeId;
      readonly index?: number;
      readonly branches: BranchesData;
    }
  /**
   * The same with branches of the document, each copy directly after its original. No branch may
   * contain another one.
   */
  | { readonly type: 'duplicate-branches'; readonly nodeIds: readonly NodeId[] };

export type DocumentCommand =
  | SingleCommand
  /** Runs all commands as one edit, or none of them. Each sees the effects of those before it. */
  | { readonly type: 'batch'; readonly commands: readonly SingleCommand[] }
  /**
   * Repeats changes that an event has reported in another session of the same document. Each idea
   * must still be as it is in `before`; otherwise nothing is changed and the error is
   * `revision-conflict`. The changes may have been sent as JSON.
   */
  | { readonly type: 'apply-changes'; readonly changes: readonly NodeChange[] };
