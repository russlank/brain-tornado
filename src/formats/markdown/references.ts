import { ARROWS, type Arrows, type DocumentSnapshot, type NodeId } from '../../core/index.ts';
import { readTitle, writeHeadingTitle, type TitleLosses } from './title-text.ts';

// References are links in a section of their own at the end, and their ideas have anchors for them:
//
//   - <a id="idea-1"></a>Herbs
//
//   ## References
//
//   - [Herbs](#idea-1) → [Balcony](#idea-2): grow well there
//
// A viewer shows them as links that can be clicked, and import recognizes them again.

const HEADING = 'References';
const SIGNS: Readonly<Record<Arrows, string>> = { none: '–', end: '→', both: '↔' };

/** The box of a task list item comes first, as Markdown wants it. */
const ANCHOR = /^(\[[ xX]\] )?<a id="(idea-\d+)"><\/a>/;
const LINK = String.raw`\[(?:[^\\\]]|\\.)*\]\(#(idea-\d+)\)`;
const ITEM = new RegExp(
  `^[-*+] ${LINK} ([${Object.values(SIGNS).join('')}]) ${LINK}(?:: (.*?))?\\s*$`,
);

/** Names of the ideas that have references, in reading order. */
export function anchorNamesOf(document: DocumentSnapshot): ReadonlyMap<NodeId, string> {
  const connected = new Set<NodeId>();
  for (const { fromId, toId } of document.references()) connected.add(fromId).add(toId);
  if (connected.size === 0) return new Map();
  return new Map(
    [document.rootId, ...document.descendantsOf(document.rootId)]
      .filter((id) => connected.has(id))
      .map((id, index) => [id, `idea-${index + 1}`]),
  );
}

export function writeAnchor(name: string | undefined): string {
  return name === undefined ? '' : `<a id="${name}"></a>`;
}

/** Lines of the section; empty when the document has no references. */
export function writeReferences(
  document: DocumentSnapshot,
  names: ReadonlyMap<NodeId, string>,
): string[] {
  const link = (id: NodeId) => {
    const title = document.get(id)?.title.trim() || 'Untitled';
    return `[${writeHeadingTitle(title).replaceAll(']', '\\]')}](#${names.get(id)})`;
  };
  const items = [...names.keys()].flatMap((fromId) =>
    (document.get(fromId)?.references ?? []).map(({ toId, arrows, label }) => {
      const end = label === undefined ? '' : `: ${writeHeadingTitle(label)}`;
      return `- ${link(fromId)} ${SIGNS[arrows]} ${link(toId)}${end}`;
    }),
  );
  return items.length === 0 ? [] : ['', `## ${HEADING}`, '', ...items];
}

/** Takes an anchor for references off the source of a title. */
export function readAnchor(source: string): { readonly title: string; readonly name?: string } {
  const [match, box = '', name] = ANCHOR.exec(source) ?? [];
  return match && name ? { title: box + source.slice(match.length), name } : { title: source };
}

/** A reference between two anchors. */
export interface NamedReference {
  readonly from: string;
  readonly to: string;
  readonly arrows: Arrows;
  readonly label?: string;
  /** What the label loses, because it is plain text like a title. */
  readonly lost?: TitleLosses;
  /** Counted from 1. */
  readonly line: number;
}

/**
 * Takes the section off the end of a file. When something else is in it, it is an ordinary section
 * and stays where it is.
 */
export function splitReferences(text: string): {
  readonly body: string;
  readonly references: readonly NamedReference[];
} {
  const start = text.lastIndexOf(`\n## ${HEADING}\n`);
  if (start < 0) return { body: text, references: [] };
  const firstLine = text.slice(0, start).split('\n').length + 1;
  const references = text
    .slice(start + 1)
    .split('\n')
    .flatMap((source, index) =>
      index === 0 || source.trim() === '' ? [] : [readItem(source, firstLine + index)],
    );
  const isOurs = references.length > 0 && references.every((reference) => reference !== undefined);
  return isOurs ? { body: text.slice(0, start + 1), references } : { body: text, references: [] };
}

function readItem(source: string, line: number): NamedReference | undefined {
  const [, from, sign, to, label] = ITEM.exec(source) ?? [];
  const arrows = ARROWS.find((name) => SIGNS[name] === sign);
  if (!from || !to || !arrows) return undefined;
  if (!label) return { from, to, arrows, line };
  const { text, lost } = readTitle(label);
  return { from, to, arrows, label: text, lost, line };
}
