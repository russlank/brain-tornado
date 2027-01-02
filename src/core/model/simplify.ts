/** Latin, Greek and Cyrillic accents, and Arabic vowel marks. In other scripts, marks are letters. */
const ACCENTS = /[\u0300-\u036f\u064b-\u065f]/g;

export function withoutAccents(text: string): string {
  return text.normalize('NFKD').replace(ACCENTS, '');
}

/** Texts that mean the same to somebody who searches become equal. */
export function simplify(text: string): string {
  return withoutAccents(text).toLowerCase().replace(/\s+/g, ' ');
}
