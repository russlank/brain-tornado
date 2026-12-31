import type { NodeId } from './model/node.ts';

export type IssueCode =
  | 'invalid-structure'
  | 'unknown-field'
  | 'invalid-id'
  | 'invalid-content'
  | 'limit-exceeded'
  | 'missing-node'
  | 'root-has-parent'
  | 'duplicate-child'
  | 'multiple-parents'
  | 'orphan-node'
  | 'cycle'
  | 'invalid-reference';

/** One reason why data is not a valid document. */
export interface Issue {
  readonly code: IssueCode;
  readonly message: string;
  readonly nodeId?: NodeId;
}

export type ErrorCode =
  | 'invalid-command'
  | 'invalid-content'
  | 'invalid-document'
  | 'limit-exceeded'
  | 'unknown-node'
  | 'duplicate-id'
  | 'id-generation-failed'
  | 'root-operation'
  | 'move-into-own-branch'
  | 'self-reference'
  | 'index-out-of-range'
  | 'revision-conflict';

/** Why an operation was rejected. A rejected operation has changed nothing. */
export interface OperationError {
  readonly code: ErrorCode;
  readonly message: string;
  readonly nodeId?: NodeId;
  /** Position of the failing command within its batch. */
  readonly step?: number;
  /** Details when a document or branch is invalid. */
  readonly issues?: readonly Issue[];
}

export interface Failure {
  readonly ok: false;
  readonly error: OperationError;
}
