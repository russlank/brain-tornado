import type { Limits } from '../limits.ts';
import { idProblem } from '../model/content.ts';
import type { IdGenerator } from '../model/ids.ts';
import { isRecord } from '../model/json.ts';
import { createReference, isArrows, type IdeaNode, type NodeId } from '../model/node.ts';
import { readBranch } from '../model/read.ts';
import { mapReferences, referenceTo } from '../model/references.ts';
import { branchIds, isInBranch, type NodeLookup } from '../model/tree.ts';
import {
  requireIndex,
  requireMetadata,
  requireNode,
  requirePlace,
  requireSpace,
  requireText,
  type Place,
} from './checks.ts';
import type { Draft } from './draft.ts';
import { reject, Rejection } from './rejection.ts';
import type { NewNode, SingleCommand } from './types.ts';

export interface CommandContext {
  readonly limits: Limits;
  readonly createId: IdGenerator;
}

/** Applies a command to the draft and returns the ID of the node it created, if any. */
type Handler<C> = (draft: Draft, command: C, context: CommandContext) => NodeId | undefined;

type Handlers = {
  readonly [T in SingleCommand['type']]: Handler<Extract<SingleCommand, { type: T }>>;
};

/** To add a command, add its type to `SingleCommand` and its handler here. */
const HANDLERS: Handlers = {
  'add-child': (draft, { parentId, index, node }, context) =>
    addNode(draft, { parentId, index: requireIndex(draft, parentId, index) }, node, context),

  'insert-sibling': (draft, { siblingId, position, node }, context) => {
    if (position !== 'before' && position !== 'after') {
      reject('invalid-command', 'The position must be "before" or "after".');
    }
    const { parentId, index } = requirePlace(draft, siblingId, 'The root has no siblings.');
    const place = { parentId, index: position === 'after' ? index + 1 : index };
    return addNode(draft, place, node, context);
  },

  'update-node': (draft, { nodeId, changes }, { limits }) => {
    const node = requireNode(draft, nodeId);
    if (!isRecord(changes as unknown)) {
      reject('invalid-command', 'An update needs changes.', nodeId);
    }
    const { title = node.title, notes = node.notes, metadata = node.metadata, ...rest } = changes;
    if (Object.keys(rest).length > 0) {
      reject('invalid-command', 'An update can change only title, notes and metadata.', nodeId);
    }
    draft.put({
      id: node.id,
      title: requireText('title', title, limits),
      ...(notes !== undefined && notes !== null && { notes: requireText('notes', notes, limits) }),
      ...(metadata !== undefined &&
        metadata !== null && { metadata: requireMetadata(metadata, limits) }),
      ...(node.references && { references: node.references }),
      children: node.children,
    });
    return undefined;
  },

  'delete-branch': (draft, { nodeId }) => {
    requirePlace(draft, nodeId, 'The root cannot be deleted.');
    draft.removeBranch(nodeId);
    return undefined;
  },

  'move-branch': (draft, { nodeId, parentId, index }) => {
    moveBranches(draft, [nodeId], parentId, index);
    return undefined;
  },

  'move-branches': (draft, { nodeIds, parentId, index }) => {
    if (!Array.isArray(nodeIds as unknown)) {
      reject('invalid-command', 'Moving branches needs a list of nodes.');
    }
    moveBranches(draft, nodeIds, parentId, index);
    return undefined;
  },

  reorder: (draft, { nodeId, index }) => {
    if ((index as unknown) === undefined) reject('invalid-command', 'Reordering needs an index.');
    const { parentId } = requirePlace(draft, nodeId, 'The root cannot be moved.');
    moveBranches(draft, [nodeId], parentId, index);
    return undefined;
  },

  'set-reference': (draft, { fromId, toId, arrows, label }, { limits }) => {
    if (!isArrows(arrows)) reject('invalid-command', 'The arrows must be none, end or both.');
    if (label !== undefined) requireText('label', label, limits);
    requireNode(draft, fromId);
    requireNode(draft, toId);
    if (fromId === toId) reject('self-reference', 'An idea cannot refer to itself.', fromId);
    const reverse = referenceTo(draft.get(toId), fromId);
    const known = reverse ?? referenceTo(draft.get(fromId), toId);
    // Without a direction, it does not matter where a reference starts, so it stays there.
    const [from, to] = reverse && arrows !== 'end' ? [toId, fromId] : [fromId, toId];
    // When it is turned round, it moves to the other idea.
    removeReference(draft, to, from);
    const node = requireNode(draft, from);
    const references = node.references ?? [];
    const reference = createReference(to, arrows, label ?? known?.label);
    const isInPlace = referenceTo(node, to) !== undefined;
    if (!isInPlace && references.length >= limits.references) {
      reject('limit-exceeded', `An idea can have at most ${limits.references} references.`, from);
    }
    draft.put({
      ...node,
      references: isInPlace
        ? references.map((other) => (other.toId === to ? reference : other))
        : [...references, reference],
    });
    return undefined;
  },

  'remove-reference': (draft, { fromId, toId }) => {
    requireNode(draft, fromId);
    requireNode(draft, toId);
    removeReference(draft, fromId, toId);
    removeReference(draft, toId, fromId);
    return undefined;
  },

  'insert-branch': (draft, { parentId, index, branch }, context) => {
    const place = { parentId, index: requireIndex(draft, parentId, index) };
    const { value: tree, issues } = readBranch(branch, context.limits);
    if (issues) {
      const message = 'The branch to insert is not valid.';
      throw new Rejection({ code: 'invalid-document', message, issues });
    }
    return copyBranch(draft, tree.nodes, tree.rootId, place, context);
  },

  'duplicate-branch': (draft, { nodeId }, context) => {
    const { parentId, index } = requirePlace(draft, nodeId, 'The root cannot be duplicated.');
    return copyBranch(draft, draft, nodeId, { parentId, index: index + 1 }, context);
  },
};

export function stageCommand(
  draft: Draft,
  command: SingleCommand,
  context: CommandContext,
): NodeId | undefined {
  if (!isRecord(command as unknown) || !Object.hasOwn(HANDLERS, command.type)) {
    return reject('invalid-command', 'Unknown command.');
  }
  // The key and the command have the same type, which the compiler cannot relate here.
  const handler = HANDLERS[command.type] as Handler<SingleCommand>;
  return handler(draft, command, context);
}

/** Does nothing when there is no such reference. */
function removeReference(draft: Draft, fromId: NodeId, toId: NodeId): void {
  const node = requireNode(draft, fromId);
  if (!referenceTo(node, toId)) return;
  const references = node.references?.filter((reference) => reference.toId !== toId) ?? [];
  draft.put({ ...node, references });
}

function addNode(draft: Draft, place: Place, content: NewNode, context: CommandContext): NodeId {
  if (!isRecord(content as unknown)) reject('invalid-command', 'A new node needs content.');
  const { title, notes, metadata } = content;
  const { limits } = context;
  requireSpace(draft, 1, limits);
  const id = content.id === undefined ? newId(draft, context) : unusedId(draft, content.id, limits);
  draft.put({
    id,
    title: requireText('title', title, limits),
    ...(notes !== undefined && { notes: requireText('notes', notes, limits) }),
    ...(metadata !== undefined && { metadata: requireMetadata(metadata, limits) }),
    children: [],
  });
  draft.attach(id, place.parentId, place.index);
  return id;
}

function moveBranches(
  draft: Draft,
  ids: readonly NodeId[],
  parentId: NodeId,
  index: number | undefined,
): void {
  for (const id of ids) requirePlace(draft, id, 'The root cannot be moved.');
  requireNode(draft, parentId);
  const moved = new Set(ids);
  if (moved.size < ids.length) reject('invalid-command', 'A branch is moved twice.');
  for (const id of ids) {
    if (isInBranch(draft, parentId, id)) {
      reject('move-into-own-branch', 'A branch cannot be moved into itself.', id);
    }
    for (let above = draft.parentOf(id); above !== undefined; above = draft.parentOf(above)) {
      if (moved.has(above))
        reject('invalid-command', 'A moved branch contains another one.', above);
    }
  }

  // Detaching first makes `index` the final position, also within the same parent.
  for (const id of ids) draft.detach(id);
  const position = requireIndex(draft, parentId, index);
  ids.forEach((id, offset) => draft.attach(id, parentId, position + offset));
}

/** Copies a branch with new IDs. The source may be the draft itself. References to others stay out. */
function copyBranch(
  draft: Draft,
  source: NodeLookup,
  sourceId: NodeId,
  place: Place,
  context: CommandContext,
): NodeId {
  const nodes = branchIds(source, sourceId).map((id) => source.get(id) as IdeaNode);
  requireSpace(draft, nodes.length, context.limits);

  const newIds = new Map<NodeId, NodeId>();
  const used = new Set<NodeId>();
  for (const { id } of nodes) {
    const copyId = newId(draft, context, used);
    newIds.set(id, copyId);
    used.add(copyId);
  }
  const copyIdOf = (id: NodeId) => newIds.get(id) as NodeId;
  for (const node of nodes) {
    draft.put({
      ...node,
      id: copyIdOf(node.id),
      references: mapReferences(node.references, (id) => newIds.get(id)),
      children: node.children.map(copyIdOf),
    });
  }
  draft.attach(copyIdOf(sourceId), place.parentId, place.index);
  return copyIdOf(sourceId);
}

function unusedId(draft: Draft, id: NodeId, limits: Limits): NodeId {
  const problem = idProblem(id, limits);
  if (problem) reject('invalid-content', problem);
  if (draft.get(id)) reject('duplicate-id', 'The ID is already in use.', id);
  return id;
}

function newId(draft: Draft, context: CommandContext, used?: ReadonlySet<NodeId>): NodeId {
  for (let attempt = 0; attempt < 10; attempt++) {
    const id = context.createId();
    if (!idProblem(id, context.limits) && !draft.get(id) && !used?.has(id)) return id;
  }
  return reject('id-generation-failed', 'No unused ID could be generated.');
}
