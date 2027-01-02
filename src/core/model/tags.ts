import { simplify } from './simplify.ts';
import type { DocumentSnapshot } from './snapshot.ts';

/**
 * A `#` with a word that begins with a letter, so that `#12` is none. Nothing that belongs to a word
 * or an address may stand before it, as in `C#` and `page.html#top`.
 */
const TAG = /(?<![\p{L}\p{M}\p{N}_#&/])#\p{L}(?:[\p{L}\p{M}\p{N}._-]*[\p{L}\p{M}\p{N}])?/gu;

/** A part of a text: a tag as it is written, such as `#Garden`, or what lies between tags. */
export interface TextPart {
  readonly text: string;
  readonly isTag: boolean;
}

/** Splits a text at its tags. The parts together are the whole text. */
export function splitAtTags(text: string): readonly TextPart[] {
  const parts: TextPart[] = [];
  const add = (part: string, isTag: boolean) => {
    if (part !== '') parts.push({ text: part, isTag });
  };
  let end = 0;
  for (const { 0: tag, index } of text.matchAll(TAG)) {
    add(text.slice(end, index), false);
    add(tag, true);
    end = index + tag.length;
  }
  add(text.slice(end), false);
  return parts;
}

/**
 * The tags in some texts as they are written, each once. Like in a search, upper and lower case and
 * accents make no difference.
 */
export function tagsOf(...texts: readonly (string | undefined)[]): readonly string[] {
  const tags = new Map<string, string>();
  for (const [tag] of texts.flatMap((text = '') => [...text.matchAll(TAG)])) {
    const key = simplify(tag);
    if (!tags.has(key)) tags.set(key, tag);
  }
  return [...tags.values()];
}

/** All tags of a document, those of the most ideas first. */
export function tagsInUse(document: DocumentSnapshot, { notes = true } = {}): readonly string[] {
  const uses = new Map<string, { readonly tag: string; count: number }>();
  for (const id of document.readingOrder()) {
    const node = document.get(id);
    for (const tag of tagsOf(node?.title, notes ? node?.notes : undefined)) {
      const key = simplify(tag);
      const use = uses.get(key) ?? { tag, count: 0 };
      use.count += 1;
      uses.set(key, use);
    }
  }
  return [...uses.values()].sort((a, b) => b.count - a.count).map(({ tag }) => tag);
}
