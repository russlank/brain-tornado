import {
  createSession,
  type DocumentData,
  type DocumentSession,
  type IdeaNode,
  type NodeId,
  type SessionOptions,
} from '../../src/core/index.ts';
import { DEFAULT_LIMITS, type Limits } from '../../src/core/limits.ts';
import { readDocument } from '../../src/core/model/read.ts';
import type { DocumentSnapshot } from '../../src/core/model/snapshot.ts';

/** Builds document data from child lists; the first key is the root and each title equals its ID. */
export function tree(children: Record<NodeId, NodeId[]>): DocumentData {
  const nodes: Record<NodeId, IdeaNode> = {};
  const add = (id: NodeId, list: NodeId[]) => (nodes[id] = { id, title: id, children: list });
  for (const [id, list] of Object.entries(children)) {
    add(id, list);
    for (const child of list) if (!(child in children)) add(child, []);
  }
  return { documentId: 'doc', rootId: Object.keys(children)[0] as NodeId, nodes };
}

export function snapshotOf(data: DocumentData, limits: Limits = DEFAULT_LIMITS): DocumentSnapshot {
  const { value, issues } = readDocument(data, limits);
  if (issues) throw new Error(JSON.stringify(issues));
  return value;
}

/** The hierarchy as text, for example `root(a(a1 a2) b)`. */
export function outline(document: DocumentSnapshot, id: NodeId = document.rootId): string {
  const children = document.childrenOf(id).map((child) => outline(document, child.id));
  return children.length > 0 ? `${id}(${children.join(' ')})` : id;
}

/** root(a(a1 a2 a3) b(b1) c) */
export const sample = (): DocumentData =>
  tree({ root: ['a', 'b', 'c'], a: ['a1', 'a2', 'a3'], b: ['b1'] });

export function counterIds(prefix = 'new'): () => string {
  let count = 0;
  return () => `${prefix}${++count}`;
}

/** New ideas get the IDs `new1`, `new2` and so on. */
export function openSession(
  data: DocumentData = sample(),
  options: SessionOptions = {},
): DocumentSession {
  const result = createSession(data, { createId: counterIds(), ...options });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.session;
}
