import type { Limits } from '../limits.ts';
import { isRecord } from '../model/json.ts';
import { sameNode, type IdeaNode, type NodeId } from '../model/node.ts';
import { MAX_ISSUES, readNode } from '../model/read.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';
import type { Issue } from '../result.ts';
import { changedTree, isEffective, type CommandEffect, type NodeChange } from './changes.ts';
import { reject, Rejection } from './rejection.ts';

const CHANGE_FIELDS = ['nodeId', 'before', 'after'];

/**
 * Repeats changes that were made elsewhere to a copy of this document. They come from outside, so
 * they may be wrong in ways that the handlers of other commands rule out.
 */
export function receiveChanges(
  document: DocumentSnapshot,
  input: unknown,
  limits: Limits,
): CommandEffect {
  const changes = readChanges(document, input, limits);
  if (changes.length === 0) return { document, changes, created: [] };
  const { value: tree, issues: found } = changedTree(document, changes);
  if (found) {
    const message = 'The changes do not lead to a valid document.';
    const issues = found.slice(0, MAX_ISSUES);
    throw new Rejection({ code: 'invalid-document', message, issues });
  }
  if (tree.nodes.size > limits.nodes) {
    reject('limit-exceeded', `A document can have at most ${limits.nodes} nodes.`);
  }
  const changed = document.withTree(tree);
  return { document: changed, changes, created: addedBranches(changed, changes) };
}

/** Every idea must still be as it was there before the change, so that no other edit is lost. */
function readChanges(
  document: DocumentSnapshot,
  input: unknown,
  limits: Limits,
): readonly NodeChange[] {
  if (!Array.isArray(input)) reject('invalid-command', 'A list of changes is needed.');
  const known = new Set<NodeId>();
  const changes = (input as unknown[]).map((item) => {
    const change = readChange(item, limits);
    const { nodeId } = change;
    if (known.has(nodeId)) reject('invalid-command', 'An idea is listed twice.', nodeId);
    known.add(nodeId);
    const current = document.get(nodeId);
    if (!sameNode(current, change.before)) {
      reject('revision-conflict', 'The idea has changed in the meantime.', nodeId);
    }
    return Object.freeze({ ...change, before: current });
  });
  return Object.freeze(changes.filter(isEffective));
}

/** The top node of each branch that the changes add. */
function addedBranches(
  document: DocumentSnapshot,
  changes: readonly NodeChange[],
): readonly NodeId[] {
  const added = new Set(changes.filter(({ before }) => !before).map(({ nodeId }) => nodeId));
  return [...added].filter((id) => !added.has(document.parentOf(id) ?? ''));
}

function readChange(input: unknown, limits: Limits): NodeChange {
  if (
    !isRecord(input) ||
    typeof input.nodeId !== 'string' ||
    Object.keys(input).some((key) => !CHANGE_FIELDS.includes(key))
  ) {
    return reject('invalid-command', 'A change needs "nodeId", and "before", "after" or both.');
  }
  const { nodeId } = input;
  const read = (side: unknown) => (side === undefined ? undefined : readSide(nodeId, side, limits));
  return { nodeId, before: read(input.before), after: read(input.after) };
}

function readSide(nodeId: NodeId, input: unknown, limits: Limits): IdeaNode {
  const issues: Issue[] = [];
  const node = readNode(nodeId, input, issues, limits);
  if (node) return node;
  const message = 'A changed idea is not valid.';
  throw new Rejection({ code: 'invalid-document', message, nodeId, issues });
}
