import type { NodeId } from './node.ts';
import type { DocumentSnapshot } from './snapshot.ts';

/**
 * The nodes whose title or notes contain the text, in reading order. Upper and lower case, accents
 * and the amount of white space make no difference. A blank text finds nothing.
 */
export function findNodes(document: DocumentSnapshot, text: string): readonly NodeId[] {
  const wanted = simplify(text).trim();
  if (wanted === '') return [];
  const contains = (value = '') => simplify(value).includes(wanted);
  return [document.rootId, ...document.descendantsOf(document.rootId)].filter((id) => {
    const node = document.get(id);
    return node && (contains(node.title) || contains(node.notes));
  });
}

/** Latin, Greek and Cyrillic accents, and Arabic vowel marks. In other scripts, marks are letters. */
const ACCENTS = /[\u0300-\u036f\u064b-\u065f]/g;

function simplify(text: string): string {
  return text.normalize('NFKD').replace(ACCENTS, '').toLowerCase().replace(/\s+/g, ' ');
}
