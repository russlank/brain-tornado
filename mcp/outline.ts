import type { DocumentSnapshot, IdeaNode, NodeId } from '../src/headless.ts';

/** So many ideas fit into one answer. An assistant can read the rest branch by branch. */
const MAX_IDEAS = 500;

export interface OutlineOptions {
  /** Levels below the top idea. */
  readonly depth?: number | undefined;
  /** Shows the text of the notes, and not only that there are some. */
  readonly withNotes?: boolean | undefined;
}

/** A branch as an indented list, one idea per line. Texts are in quotes, so that they stay on the line. */
export function outlineOf(
  document: DocumentSnapshot,
  topId: NodeId,
  { depth = Infinity, withNotes = false }: OutlineOptions,
): string {
  const lines: string[] = [];
  const levels = new Map<NodeId | undefined, number>([[document.parentOf(topId), -1]]);
  let left = 0;
  for (const id of [topId, ...document.descendantsOf(topId)]) {
    // A parent always comes before its children.
    const level = (levels.get(document.parentOf(id)) ?? 0) + 1;
    levels.set(id, level);
    if (level > depth) continue;
    if (lines.length === MAX_IDEAS) left += 1;
    else lines.push('  '.repeat(level) + lineFor(document, id, level === depth, withNotes));
  }
  if (left > 0) lines.push(`${left} more ideas are not shown. Read single branches by their id.`);
  return lines.join('\n');
}

function lineFor(
  document: DocumentSnapshot,
  id: NodeId,
  isLowest: boolean,
  withNotes: boolean,
): string {
  const { title, notes, references = [], children } = document.get(id) as IdeaNode;
  const details = [`id: ${id}`];
  if (notes) details.push(withNotes ? `notes: ${JSON.stringify(notes)}` : 'has notes');
  for (const { toId, label } of references) {
    details.push(`refers to: ${toId}${label ? ` ${JSON.stringify(label)}` : ''}`);
  }
  if (isLowest && children.length > 0) details.push(`children not shown: ${children.length}`);
  return `- ${JSON.stringify(title)} (${details.join(', ')})`;
}
