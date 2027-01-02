import { type Arrows, type DocumentSnapshot, type IdeaNode, type NodeId } from '../src/headless.ts';
import { shortIdsOf } from './ids.ts';

/** Characters in an answer. More would fill the memory of an assistant, and some programs cut it off. */
const MAX_LENGTH = 30_000;

export interface OutlineOptions {
  /** Levels below the top ideas. */
  readonly depth?: number | undefined;
  /** Shows the text of the notes, and not only that there are some. */
  readonly withNotes?: boolean | undefined;
  /** Shows only these ideas and those above them. */
  readonly found?: ReadonlySet<NodeId> | undefined;
  /** About so many characters. */
  readonly maxLength?: number;
}

export interface Outline {
  readonly text: string;
  /** How many of the ideas, or of those found, are not in the text. */
  readonly missing: number;
  /** Whether some are missing because they did not fit, and not because of `depth`. */
  readonly isCut: boolean;
}

/**
 * Branches as an indented list, one idea per line. Texts are in quotes, so that they stay on the
 * line. When not everything fits, the lowest levels are left out and not the last branches, so that
 * all parts of a large tree can be seen.
 */
export function outlineOf(
  document: DocumentSnapshot,
  topIds: readonly NodeId[],
  { depth = Infinity, withNotes = false, found, maxLength = MAX_LENGTH }: OutlineOptions = {},
): Outline {
  const shown = found && document.withAncestors(found);
  const shortId = shortIdsOf(document);
  const lines = new Map<NodeId, Line>();
  let left = maxLength;
  let isCut = false;
  let ids = topIds;
  /** How much to show of a level that does not fit. */
  const partOf = (level: number, fitting: number) => {
    // The first idea is always there, even if its notes are too long.
    if (level === 0) return Math.max(1, fitting);
    // A long list directly below the top begins at least. Elsewhere, a part would hide branches.
    return level === 1 && topIds.length === 1 ? fitting : 0;
  };
  for (let level = 0; level <= depth && ids.length > 0 && !isCut; level++) {
    const next = ids.map((id) => {
      const line = lineFor(document.get(id) as IdeaNode, level, withNotes, shortId);
      return [id, line] as const;
    });
    const end = next.findIndex(([, { start, details }]) => {
      left -= start.length + details.join(', ').length;
      return left < 0;
    });
    isCut = end >= 0;
    for (const [id, line] of isCut ? next.slice(0, partOf(level, end)) : next) lines.set(id, line);
    ids = ids
      .flatMap((id) => document.get(id)?.children ?? [])
      .filter((id) => shown?.has(id) !== false);
  }

  const branches = topIds.flatMap((id) => [id, ...document.descendantsOf(id)]);
  const text = branches.flatMap((id) => {
    const line = lines.get(id);
    if (!line) return [];
    const hidden = document.get(id)?.children.filter((child) => !lines.has(child)).length ?? 0;
    const details = [...line.details, ...incomingOf(document, id, lines, shortId)];
    if (hidden > 0) details.push(`children not shown: ${hidden}`);
    return `${line.start} (${details.join(', ')})`;
  });
  const missing = branches.filter((id) => found?.has(id) !== false && !lines.has(id)).length;
  return { text: text.join('\n'), missing, isCut };
}

/** The titles from the root to an idea. */
export function pathTo(document: DocumentSnapshot, id: NodeId): string {
  const ids = [...document.ancestorsOf(id).reverse(), id];
  return ids.map((id) => JSON.stringify(document.get(id)?.title)).join(' > ');
}

interface Line {
  readonly start: string;
  readonly details: readonly string[];
}

/** How a reference reads from the idea where it starts. */
const REFERENCE: Record<Arrows, string> = {
  end: 'refers to',
  both: 'linked both ways with',
  none: 'linked with',
};

function lineFor(
  { id, title, notes, references = [] }: IdeaNode,
  level: number,
  withNotes: boolean,
  shortId: (id: NodeId) => string,
): Line {
  const details = [`id: ${shortId(id)}`];
  if (notes) details.push(withNotes ? `notes: ${JSON.stringify(notes)}` : 'has notes');
  for (const { toId, arrows, label } of references) {
    details.push(referenceText(REFERENCE[arrows], shortId(toId), label));
  }
  return { start: `${'  '.repeat(level)}- ${JSON.stringify(title)}`, details };
}

/** References from ideas that are not in the list, because there nobody would see them. */
function incomingOf(
  document: DocumentSnapshot,
  id: NodeId,
  listed: ReadonlyMap<NodeId, unknown>,
  shortId: (id: NodeId) => string,
): readonly string[] {
  return document.referrersOf(id).flatMap((fromId) => {
    const reference = listed.has(fromId) ? undefined : document.referenceBetween(fromId, id);
    if (!reference) return [];
    const { arrows, label } = reference;
    const text = arrows === 'end' ? 'referred to by' : REFERENCE[arrows];
    return [referenceText(text, shortId(fromId), label)];
  });
}

function referenceText(text: string, id: string, label: string | undefined): string {
  return `${text}: ${id}${label ? ` ${JSON.stringify(label)}` : ''}`;
}
