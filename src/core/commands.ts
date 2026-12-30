import { copyJsonObject, idProblem, textProblem, type ContentProblem } from './content.ts';
import { applyChanges, Draft, type NodeChange } from './draft.ts';
import type { IdGenerator } from './ids.ts';
import { isRecord, type JsonObject } from './json.ts';
import type { Limits } from './limits.ts';
import type { BranchData, IdeaNode, NodeId } from './model.ts';
import { createNode, readBranch } from './read.ts';
import type { Failure, OperationError } from './result.ts';
import { branchIds, isInBranch, type DocumentSnapshot, type NodeSource } from './snapshot.ts';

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

export interface CommandContext {
  readonly limits: Limits;
  readonly createId: IdGenerator;
}

export interface CommandSuccess {
  readonly ok: true;
  readonly document: DocumentSnapshot;
  /** Empty when the command had no effect; `document` is then the original object. */
  readonly changes: readonly NodeChange[];
  /** For each added node or branch still present at the end, its (top) node, in command order. */
  readonly created: readonly NodeId[];
}

/** Runs a command without side effects: the given document is never changed. */
export function runCommand(
  document: DocumentSnapshot,
  command: DocumentCommand,
  context: CommandContext,
): CommandSuccess | Failure {
  const draft = new Draft(document);
  const created: NodeId[] = [];
  let step: number | undefined;
  try {
    if (isRecord(command) && command.type === 'batch') {
      if (!Array.isArray(command.commands)) {
        reject('invalid-command', 'A batch needs a list of commands.');
      }
      step = 0;
      for (const single of command.commands) {
        const id = stage(draft, single, context);
        if (id !== undefined) created.push(id);
        step += 1;
      }
    } else {
      const id = stage(draft, command, context);
      if (id !== undefined) created.push(id);
    }
  } catch (error) {
    if (!(error instanceof Rejection)) throw error;
    return { ok: false, error: step === undefined ? error.reason : { ...error.reason, step } };
  }

  const changes = draft.changes();
  return {
    ok: true,
    document: changes.length > 0 ? applyChanges(document, changes, 'forward') : document,
    changes,
    created: created.filter((id) => draft.get(id)),
  };
}

/** Leaves the staging of a command; `runCommand` turns it into a failure result. */
class Rejection extends Error {
  readonly reason: OperationError;
  constructor(reason: OperationError) {
    super(reason.message);
    this.reason = reason;
  }
}

function reject(code: OperationError['code'], message: string, nodeId?: NodeId): never {
  throw new Rejection({ code, message, ...(nodeId !== undefined && { nodeId }) });
}

/** Applies one command to the draft and returns the ID of the node it created, if any. */
function stage(draft: Draft, command: SingleCommand, context: CommandContext): NodeId | undefined {
  if (!isRecord(command)) reject('invalid-command', 'A command must be an object.');
  switch (command.type) {
    case 'add-child':
      return addNode(draft, command.parentId, command.index, command.node, context);

    case 'insert-sibling': {
      if (command.position !== 'before' && command.position !== 'after') {
        reject('invalid-command', 'The position must be "before" or "after".');
      }
      const { parentId, index } = placeOf(draft, command.siblingId, 'The root has no siblings.');
      const offset = command.position === 'after' ? 1 : 0;
      return addNode(draft, parentId, index + offset, command.node, context);
    }

    case 'update-node':
      updateNode(draft, command.nodeId, command.changes, context.limits);
      return undefined;

    case 'delete-branch': {
      placeOf(draft, command.nodeId, 'The root cannot be deleted.');
      unlink(draft, command.nodeId);
      for (const id of branchIds(draft, command.nodeId)) draft.remove(id);
      return undefined;
    }

    case 'move-branch':
      moveBranch(draft, command.nodeId, command.parentId, command.index);
      return undefined;

    case 'reorder': {
      if (command.index === undefined) reject('invalid-command', 'Reordering needs an index.');
      const { parentId } = placeOf(draft, command.nodeId, 'The root cannot be moved.');
      moveBranch(draft, command.nodeId, parentId, command.index);
      return undefined;
    }

    case 'insert-branch': {
      requireNode(draft, command.parentId);
      const { snapshot, issues } = readBranch(command.branch, context.limits);
      if (!snapshot) {
        throw new Rejection({
          code: 'invalid-document',
          message: 'The branch to insert is not valid.',
          issues,
        });
      }
      return copyBranch(draft, snapshot, snapshot.rootId, command.parentId, command.index, context);
    }

    case 'duplicate-branch': {
      const { parentId, index } = placeOf(draft, command.nodeId, 'The root cannot be duplicated.');
      return copyBranch(draft, draft, command.nodeId, parentId, index + 1, context);
    }

    default:
      return reject('invalid-command', 'Unknown command type.');
  }
}

function addNode(
  draft: Draft,
  parentId: NodeId,
  index: number | undefined,
  content: NewNode,
  context: CommandContext,
): NodeId {
  requireNode(draft, parentId);
  if (!isRecord(content as unknown)) reject('invalid-command', 'A new node needs content.');
  requireSpace(draft, 1, context.limits);

  let id = content.id;
  if (id === undefined) {
    id = newId(draft, context);
  } else {
    const problem = idProblem(id, context.limits);
    if (problem) reject('invalid-content', problem);
    if (draft.get(id)) reject('duplicate-id', 'The ID is already in use.', id);
  }

  const { title, notes, metadata } = content;
  checkText('title', title, context.limits);
  if (notes !== undefined) checkText('notes', notes, context.limits);
  draft.put(
    createNode({
      id,
      title,
      ...(notes !== undefined && { notes }),
      ...(metadata !== undefined && { metadata: checkMetadata(metadata, context.limits) }),
      children: [],
    }),
  );
  link(draft, id, parentId, index);
  return id;
}

function updateNode(draft: Draft, nodeId: NodeId, changes: NodeUpdate, limits: Limits): void {
  const node = requireNode(draft, nodeId);
  if (!isRecord(changes as unknown)) reject('invalid-command', 'An update needs changes.', nodeId);
  for (const key of Object.keys(changes)) {
    if (key !== 'title' && key !== 'notes' && key !== 'metadata') {
      reject('invalid-command', 'An update can change only title, notes and metadata.', nodeId);
    }
  }

  const { title = node.title, notes = node.notes, metadata = node.metadata } = changes;
  checkText('title', title, limits);
  if (notes !== undefined && notes !== null) checkText('notes', notes, limits);
  draft.put(
    createNode({
      id: node.id,
      title,
      ...(notes !== undefined && notes !== null && { notes }),
      ...(metadata !== undefined &&
        metadata !== null && { metadata: checkMetadata(metadata, limits) }),
      children: node.children,
    }),
  );
}

function moveBranch(
  draft: Draft,
  nodeId: NodeId,
  parentId: NodeId,
  index: number | undefined,
): void {
  placeOf(draft, nodeId, 'The root cannot be moved.');
  requireNode(draft, parentId);
  if (isInBranch(draft, parentId, nodeId)) {
    reject('move-into-own-branch', 'A branch cannot be moved into itself.', nodeId);
  }
  // Removing the node first makes `index` the final position, also within the same parent.
  unlink(draft, nodeId);
  link(draft, nodeId, parentId, index);
}

/** Copies a branch with new IDs. `source` may be the draft itself. */
function copyBranch(
  draft: Draft,
  source: NodeSource,
  sourceId: NodeId,
  parentId: NodeId,
  index: number | undefined,
  context: CommandContext,
): NodeId {
  const sourceIds = branchIds(source, sourceId);
  requireSpace(draft, sourceIds.length, context.limits);

  const newIds = new Map<NodeId, NodeId>();
  const used = new Set<NodeId>();
  for (const id of sourceIds) {
    const copyId = newId(draft, context, used);
    newIds.set(id, copyId);
    used.add(copyId);
  }
  for (const [id, copyId] of newIds) {
    const node = source.get(id) as IdeaNode;
    const children = node.children.map((child) => newIds.get(child) as NodeId);
    draft.put(createNode({ ...node, id: copyId, children }));
    for (const child of children) draft.setParent(child, copyId);
  }
  const copyRootId = newIds.get(sourceId) as NodeId;
  link(draft, copyRootId, parentId, index);
  return copyRootId;
}

function link(draft: Draft, id: NodeId, parentId: NodeId, index: number | undefined): void {
  const parent = requireNode(draft, parentId);
  const count = parent.children.length;
  const position = index ?? count;
  if (!Number.isInteger(position) || position < 0 || position > count) {
    reject('index-out-of-range', `The index must be a whole number from 0 to ${count}.`, parentId);
  }
  draft.put(createNode({ ...parent, children: parent.children.toSpliced(position, 0, id) }));
  draft.setParent(id, parentId);
}

function unlink(draft: Draft, id: NodeId): void {
  const parent = requireNode(draft, draft.parentOf(id) as NodeId);
  draft.put(createNode({ ...parent, children: parent.children.filter((child) => child !== id) }));
}

function requireNode(draft: Draft, id: NodeId): IdeaNode {
  return draft.get(id) ?? reject('unknown-node', 'The node does not exist.', id);
}

/** Parent and position of a node that must not be the root. */
function placeOf(draft: Draft, id: NodeId, rootMessage: string) {
  requireNode(draft, id);
  const parentId = draft.parentOf(id);
  if (parentId === undefined) return reject('root-operation', rootMessage, id);
  return { parentId, index: requireNode(draft, parentId).children.indexOf(id) };
}

function requireSpace(draft: Draft, count: number, limits: Limits): void {
  if (draft.size + count > limits.nodes) {
    reject('limit-exceeded', `A document can have at most ${limits.nodes} nodes.`);
  }
}

function newId(draft: Draft, context: CommandContext, used?: ReadonlySet<NodeId>): NodeId {
  for (let attempt = 0; attempt < 10; attempt++) {
    const id = context.createId();
    if (!idProblem(id, context.limits) && !draft.get(id) && !used?.has(id)) return id;
  }
  return reject('id-generation-failed', 'No unused ID could be generated.');
}

function checkText(name: 'title' | 'notes', value: unknown, limits: Limits): void {
  const problem = textProblem(name, value, limits);
  if (problem) rejectContent(problem);
}

function checkMetadata(value: unknown, limits: Limits): JsonObject {
  const copy = copyJsonObject('metadata', value, limits);
  return copy.problem ? rejectContent(copy.problem) : copy.value;
}

function rejectContent({ code, message }: ContentProblem): never {
  return reject(code, message);
}
