import type { Issue } from '../result.ts';
import { sameNodeReference, type IdeaNode, type NodeId, type NodeReference } from './node.ts';

/** A connection between two ideas beside the hierarchy. There is at most one between any two. */
export interface Reference extends NodeReference {
  readonly fromId: NodeId;
}

/** What can be selected and found: an idea, or the reference between two ideas. */
export type DocumentItem =
  { readonly nodeId: NodeId } | { readonly fromId: NodeId; readonly toId: NodeId };

export function sameReference(a: Reference | undefined, b: Reference | undefined): boolean {
  if (!a || !b) return a === b;
  return a.fromId === b.fromId && sameNodeReference(a, b);
}

/** For each idea that references lead to, the ideas where they start. */
export type Referrers = ReadonlyMap<NodeId, readonly NodeId[]>;

export function referenceTo(node: IdeaNode | undefined, toId: NodeId): NodeReference | undefined {
  return node?.references?.find((reference) => reference.toId === toId);
}

/** Keeps the references for which there is a new target. */
export function mapReferences(
  references: readonly NodeReference[] | undefined,
  newTargetOf: (id: NodeId) => NodeId | undefined,
): readonly NodeReference[] {
  return (references ?? []).flatMap((reference) => {
    const toId = newTargetOf(reference.toId);
    return toId === undefined ? [] : [{ ...reference, toId }];
  });
}

/** Checks that each reference connects two different ideas, and that no two connect the same. */
export function linkReferences(nodes: ReadonlyMap<NodeId, IdeaNode>): {
  readonly referrers: Referrers;
  readonly issues: readonly Issue[];
} {
  const referrers = new Map<NodeId, NodeId[]>();
  const issues: Issue[] = [];
  for (const { id, references = [] } of nodes.values()) {
    const targets = new Set<NodeId>();
    const report = (message: string) =>
      issues.push({ code: 'invalid-reference', message, nodeId: id });
    for (const { toId } of references) {
      if (!nodes.has(toId)) report('A reference leads to an idea that does not exist.');
      else if (toId === id) report('A reference leads to its own idea.');
      // The other direction is found at whichever of the two ideas comes later.
      else if (targets.has(toId) || referrers.get(id)?.includes(toId)) {
        report('Two references connect the same ideas.');
      } else {
        targets.add(toId);
        const known = referrers.get(toId);
        if (known) known.push(id);
        else referrers.set(toId, [id]);
      }
    }
  }
  return { referrers, issues };
}
