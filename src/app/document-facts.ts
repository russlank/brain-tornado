import type { DocumentSnapshot, NodeId } from '../core/index.ts';

export interface DocumentFacts {
  readonly ideas: number;
  readonly levels: number;
  readonly withNotes: number;
  readonly references: number;
}

/** Counts in one pass. Parents come before their children, so their level is always known. */
export function factsOf(document: DocumentSnapshot): DocumentFacts {
  const { rootId } = document;
  const levels = new Map<NodeId, number>();
  let deepest = 0;
  let withNotes = 0;
  let references = 0;
  for (const id of [rootId, ...document.descendantsOf(rootId)]) {
    const parentId = document.parentOf(id);
    const level = parentId === undefined ? 1 : (levels.get(parentId) ?? 0) + 1;
    levels.set(id, level);
    deepest = Math.max(deepest, level);
    const node = document.get(id);
    if (node?.notes) withNotes += 1;
    references += node?.references?.length ?? 0;
  }
  return { ideas: levels.size, levels: deepest, withNotes, references };
}

export function count(number: number, one: string, many = `${one}s`): string {
  return `${number.toLocaleString('en')} ${number === 1 ? one : many}`;
}
