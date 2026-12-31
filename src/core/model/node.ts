import { jsonEqual, type JsonObject } from './json.ts';
import type { Arrows } from './references.ts';

export type NodeId = string;

/** A reference as the idea where it starts has it. */
export interface NodeReference {
  readonly toId: NodeId;
  readonly arrows: Arrows;
  /** Tells what the reference means; absent when there is nothing to tell. */
  readonly label?: string;
}

/** One idea. Records are frozen; an edit replaces the record. */
export interface IdeaNode {
  readonly id: NodeId;
  readonly title: string;
  /** Absent and empty notes are different values, and both are preserved. */
  readonly notes?: string;
  readonly metadata?: JsonObject;
  /** Connections to other ideas beside the hierarchy; absent when there are none. */
  readonly references?: readonly NodeReference[];
  /** The only record of the hierarchy, in sibling order. */
  readonly children: readonly NodeId[];
}

/** A branch as plain data. */
export interface BranchData {
  readonly rootId: NodeId;
  readonly nodes: Readonly<Record<NodeId, IdeaNode>>;
}

/** A whole document as plain data, for loading, saving and conversion. */
export interface DocumentData extends BranchData {
  readonly documentId: string;
  /** Saved appearance settings. The core keeps them but does not interpret them. */
  readonly presentation?: JsonObject;
}

/** A label without visible text counts as none. */
export function createReference(
  toId: NodeId,
  arrows: Arrows,
  label: string | undefined,
): NodeReference {
  return Object.freeze({ toId, arrows, ...(label?.trim() && { label }) });
}

/** Freezes a node whose values are already checked. */
export function createNode({ references = [], ...node }: IdeaNode): IdeaNode {
  return Object.freeze({
    ...node,
    ...(references.length > 0 && {
      references: Object.freeze(
        references.map(({ toId, arrows, label }) => createReference(toId, arrows, label)),
      ),
    }),
    children: Object.freeze([...node.children]),
  });
}

export function sameNode(a: IdeaNode | undefined, b: IdeaNode | undefined): boolean {
  if (a === b) return true;
  return (
    a !== undefined &&
    b !== undefined &&
    a.title === b.title &&
    a.notes === b.notes &&
    jsonEqual(a.metadata, b.metadata) &&
    sameReferences(a.references, b.references) &&
    a.children.length === b.children.length &&
    a.children.every((child, index) => child === b.children[index])
  );
}

function sameReferences(
  a: readonly NodeReference[] = [],
  b: readonly NodeReference[] = [],
): boolean {
  return (
    a.length === b.length &&
    a.every(({ toId, arrows, label }, index) => {
      const other = b[index];
      return toId === other?.toId && arrows === other.arrows && label === other.label;
    })
  );
}
