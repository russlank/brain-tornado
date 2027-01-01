import type { DocumentItem } from './references.ts';
import type { DocumentSnapshot } from './snapshot.ts';

/**
 * The ideas whose title or notes contain the text, and the references whose label does. They are in
 * reading order, each reference after the idea where it starts. Upper and lower case, accents and
 * the amount of white space make no difference. A blank text finds nothing.
 */
export function findText(document: DocumentSnapshot, text: string): readonly DocumentItem[] {
  const wanted = simplify(text).trim();
  if (wanted === '') return [];
  const contains = (value = '') => simplify(value).includes(wanted);
  return document.readingOrder().flatMap((id) => {
    const { title, notes, references = [] } = document.get(id) ?? {};
    const isFound = contains(title) || contains(notes);
    const found = references.filter(({ label }) => contains(label));
    return [
      ...(isFound ? [{ nodeId: id }] : []),
      ...found.map(({ toId }) => ({ fromId: id, toId })),
    ];
  });
}

/** Latin, Greek and Cyrillic accents, and Arabic vowel marks. In other scripts, marks are letters. */
const ACCENTS = /[\u0300-\u036f\u064b-\u065f]/g;

function simplify(text: string): string {
  return text.normalize('NFKD').replace(ACCENTS, '').toLowerCase().replace(/\s+/g, ' ');
}
