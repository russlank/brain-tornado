export type { DocumentCommand, NewNode, NodeUpdate, SingleCommand } from './commands.ts';
export type { NodeChange } from './draft.ts';
export { createDocument, createRandomId, type IdGenerator } from './ids.ts';
export type { JsonObject, JsonPrimitive, JsonValue } from './json.ts';
export { DEFAULT_LIMITS, type Limits } from './limits.ts';
export type { BranchData, DocumentData, IdeaNode, NodeId } from './model.ts';
export type { ErrorCode, Failure, Issue, IssueCode, OperationError } from './result.ts';
export type { DocumentSnapshot } from './snapshot.ts';

/** Version of the native JSON document schema. */
export const SCHEMA_VERSION = 1;
