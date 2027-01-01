import type { Limits } from '../limits.ts';
import { copyJsonObject, textProblem, type TextName } from '../model/content.ts';
import type { JsonObject } from '../model/json.ts';
import type { IdeaNode, NodeId } from '../model/node.ts';
import type { Draft } from './draft.ts';
import { reject } from './rejection.ts';

// Preconditions shared by the command handlers. Each rejects the command when it does not hold.

export function requireNode(draft: Draft, id: NodeId): IdeaNode {
  return draft.get(id) ?? reject('unknown-node', 'The node does not exist.', id);
}

export interface Place {
  readonly parentId: NodeId;
  readonly index: number;
}

/** Where a node is. The root has no place, so `rootMessage` says what cannot be done with it. */
export function requirePlace(draft: Draft, id: NodeId, rootMessage: string): Place {
  requireNode(draft, id);
  const parentId = draft.parentOf(id);
  if (parentId === undefined) return reject('root-operation', rootMessage, id);
  return { parentId, index: requireNode(draft, parentId).children.indexOf(id) };
}

/** For commands with several branches: none may be the root, be listed twice or contain another one. */
export function requireSeparateBranches(
  draft: Draft,
  ids: readonly NodeId[],
  rootMessage: string,
): void {
  if (!Array.isArray(ids as unknown)) reject('invalid-command', 'A list of nodes is needed.');
  for (const id of ids) requirePlace(draft, id, rootMessage);
  const listed = new Set(ids);
  if (listed.size < ids.length) reject('invalid-command', 'A branch is listed twice.');
  for (const id of ids) {
    for (let above = draft.parentOf(id); above !== undefined; above = draft.parentOf(above)) {
      if (listed.has(above)) {
        reject('invalid-command', 'One of the branches contains another one.', above);
      }
    }
  }
}

/** Resolves the position for a node that is added to a parent; by default the last one. */
export function requireIndex(draft: Draft, parentId: NodeId, index: number | undefined): number {
  const count = requireNode(draft, parentId).children.length;
  const position = index ?? count;
  if (!Number.isInteger(position) || position < 0 || position > count) {
    reject('index-out-of-range', `The index must be a whole number from 0 to ${count}.`, parentId);
  }
  return position;
}

export function requireSpace(draft: Draft, count: number, limits: Limits): void {
  if (draft.size + count > limits.nodes) {
    reject('limit-exceeded', `A document can have at most ${limits.nodes} nodes.`);
  }
}

export function requireText(name: TextName, value: string, limits: Limits): string {
  const problem = textProblem(name, value, limits);
  return problem ? reject(problem.code, problem.message) : value;
}

/** Returns a frozen copy. */
export function requireMetadata(value: JsonObject, limits: Limits): JsonObject {
  const { value: copy, problem } = copyJsonObject('metadata', value, limits);
  return problem ? reject(problem.code, problem.message) : copy;
}
