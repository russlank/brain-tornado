import type { DocumentSnapshot, IdeaNode, NodeId } from '../src/headless.ts';

/** With fewer characters, a guess or a slip could fit an idea that was not meant. */
const MIN_LENGTH = 5;

/**
 * Ids as an assistant sees them: only the beginning, as long as it takes to tell them apart. That
 * is less to read and easier to repeat. The ids in the file stay as they are.
 */
export function shortIdsOf(document: DocumentSnapshot): (id: NodeId) => string {
  const sorted = Array.from(document.nodes(), ({ id }) => id).sort();
  const short = new Map<NodeId, string>();
  sorted.forEach((id, index) => {
    // The ids that are most alike are neighbors.
    const same = Math.max(sameStart(id, sorted[index - 1]), sameStart(id, sorted[index + 1]));
    const start = id.slice(0, Math.max(MIN_LENGTH, same + 1));
    // Any text can be an id in a file from elsewhere, and must not look like more than an id.
    short.set(id, /^[\w.:-]+$/.test(start) ? start : JSON.stringify(start));
  });
  return (id) => short.get(id) ?? id;
}

/** Finds an idea by its complete id, or by a beginning that no other id has. */
export function findIdea(document: DocumentSnapshot, id: string): IdeaNode {
  const exact = document.get(id);
  if (exact) return exact;
  const [found, another] =
    id.length < MIN_LENGTH
      ? []
      : Array.from(document.nodes()).filter((idea) => idea.id.startsWith(id));
  if (another) throw new Error(`Several ids begin with ${id}. Read the ideas again.`);
  if (!found) throw new Error(`There is no idea with the id ${id}. Read the ideas again.`);
  return found;
}

function sameStart(a: string, b = ''): number {
  let length = 0;
  while (length < a.length && a[length] === b[length]) length += 1;
  return length;
}
