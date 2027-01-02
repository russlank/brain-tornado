// The public API of the core. Code outside `src/core` imports only from here.
export type { NodeChange } from './commands/changes.ts';
export type { DocumentCommand, NewNode, NodeUpdate, SingleCommand } from './commands/types.ts';
export { DEFAULT_LIMITS, type Limits } from './limits.ts';
export { createDocument, createRandomId, type IdGenerator } from './model/ids.ts';
export type { JsonObject, JsonPrimitive, JsonValue } from './model/json.ts';
export {
  ARROWS,
  displayTitle,
  type Arrows,
  type BranchesData,
  type DocumentData,
  type IdeaNode,
  type NodeId,
  type NodeReference,
} from './model/node.ts';
export { sameReference, type DocumentItem, type Reference } from './model/references.ts';
export type { DocumentSnapshot } from './model/snapshot.ts';
export { readDocument } from './model/read.ts';
export { readQuery, type Query } from './model/query.ts';
export { findItems, ideasOf, type SearchOptions } from './model/search.ts';
export { splitAtTags, tagsInUse, tagsOf, type TextPart } from './model/tags.ts';
export { preorder, type Checked } from './model/tree.ts';
export type { ErrorCode, Failure, Issue, IssueCode, OperationError } from './result.ts';
export type { DocumentEvent, DocumentListener, EditEvent, LoadEvent } from './session/events.ts';
export { Publisher } from './session/publisher.ts';
export {
  createSession,
  type ChangeOptions,
  type DocumentSession,
  type ExecuteOptions,
  type ExecuteSuccess,
  type LoadOptions,
  type LoadSuccess,
  type PendingSave,
  type SessionOptions,
  type SessionResult,
  type WithdrawOptions,
} from './session/session.ts';

/** Version of the native JSON document schema. */
export const SCHEMA_VERSION = 1;
