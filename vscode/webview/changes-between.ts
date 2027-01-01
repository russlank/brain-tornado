import type { DocumentSnapshot, NodeChange } from '../../src/core/index.ts';

/**
 * The changes that lead from one state of a document to another, for the command `apply-changes`.
 * Undefined when these are two different documents, or when more than the ideas differs.
 */
export function changesBetween(
  from: DocumentSnapshot,
  to: DocumentSnapshot,
): readonly NodeChange[] | undefined {
  const [before, after] = [from.toData(), to.toData()];
  if (before.documentId !== after.documentId || before.rootId !== after.rootId) return undefined;
  if (JSON.stringify(before.presentation) !== JSON.stringify(after.presentation)) return undefined;
  const ids = new Set([...Object.keys(before.nodes), ...Object.keys(after.nodes)]);
  // The command itself leaves out the ideas that are equal.
  return [...ids].map((nodeId) => ({
    nodeId,
    before: before.nodes[nodeId],
    after: after.nodes[nodeId],
  }));
}
