import { simplify, withoutAccents } from './simplify.ts';
import { tagsOf } from './tags.ts';

/** What to search for, as the user has written it. */
export interface Query {
  /** There is nothing to search for, so nothing is found. */
  readonly isEmpty: boolean;
  /** Why the query cannot be used; it then finds nothing. */
  readonly problem?: string;
  /** It names only what must be missing, such as `-#done`. */
  readonly onlyExcludes: boolean;
  /** Everything wanted is somewhere in these texts, and nothing excluded is. */
  matches(texts: readonly string[]): boolean;
}

interface Term {
  readonly isExcluded: boolean;
  isIn(text: SearchedText): boolean;
}

interface SearchedText {
  readonly raw: string;
  readonly simple: string;
}

/**
 * An expression, a phrase in quotes, a tag with alternatives, or a word; each may have a `-` before
 * it. The last quote may be missing.
 */
const TERM =
  /(-?)(?:\/((?:[^/\\\n]|\\.)+)\/(?=\s|$)|"([^"]+)(?:"|$)|(#[^\s|]+(?:\s*\|\s*[^\s|]*)+)|(\S+))/g;

/**
 * Reads what the user has typed. All parts separated by spaces must be found:
 * - `#garden`: exactly this tag, and not `#gardening`
 * - `#garden|#balcony`: one of these, or both; after the tag, there can also be a word
 * - `plan`: this text, also within a word; `"the plan"`: these words together
 * - `/v\d+/`: a regular expression
 * - `-#done`, `-plan`: what must not be there
 *
 * Upper and lower case, accents and the amount of white space make no difference.
 */
export function readQuery(text: string): Query {
  const terms: Term[] = [];
  let problem: string | undefined;
  for (const [, minus, expression, phrase, choice, word = ''] of text.matchAll(TERM)) {
    const isExcluded = minus === '-';
    if (phrase !== undefined) terms.push({ isExcluded, isIn: contains(phrase) });
    else if (choice !== undefined) terms.push({ isExcluded, isIn: oneOf(choice) });
    else if (expression === undefined) terms.push({ isExcluded, isIn: testOf(word) });
    else {
      problem ??= problemOf(expression);
      if (problem === undefined) terms.push({ isExcluded, isIn: fits(expression) });
    }
  }
  return {
    isEmpty: terms.length === 0 && problem === undefined,
    ...(problem !== undefined && { problem }),
    onlyExcludes: terms.every(({ isExcluded }) => isExcluded),
    matches(texts) {
      if (problem !== undefined || terms.length === 0) return false;
      const searched = texts.map((raw) => ({ raw, simple: simplify(raw) }));
      return terms.every(({ isExcluded, isIn }) => searched.some(isIn) !== isExcluded);
    },
  };
}

function oneOf(choice: string): Term['isIn'] {
  // What is still being typed, as in `#garden|` and `#garden|#`, would be in nearly every text.
  const words = choice.split('|').map((word) => word.trim());
  const tests = words.filter((word) => word !== '' && word !== '#').map(testOf);
  return (text) => tests.some((isIn) => isIn(text));
}

function testOf(word: string): Term['isIn'] {
  const [tag] = tagsOf(word);
  if (tag !== word) return contains(word);
  const wanted = simplify(tag);
  // In the text as it is written, where a tag may begin after a sign that is simplified to letters.
  return ({ raw, simple }) =>
    simple.includes(wanted) && tagsOf(raw).some((other) => simplify(other) === wanted);
}

function contains(text: string): Term['isIn'] {
  const wanted = simplify(text).trim();
  return ({ simple }) => simple.includes(wanted);
}

/** `^` and `$` are the ends of a line. */
function fits(expression: string): Term['isIn'] {
  const regExp = new RegExp(withoutAccents(expression), 'im');
  return ({ raw }) => regExp.test(withoutAccents(raw));
}

const MAX_EXPRESSION_LENGTH = 200;
/** With three, a few hundred letters can take seconds; with two, a few thousand stay below one. */
const MAX_REPEATS = 2;

function problemOf(expression: string): string | undefined {
  if (expression.length > MAX_EXPRESSION_LENGTH)
    return 'The expression between / and / is too long.';
  try {
    fits(expression);
  } catch {
    return 'The expression between / and / is not complete or not correct.';
  }
  return isRisky(expression)
    ? 'The expression repeats too much and could take very long.'
    : undefined;
}

/**
 * Nothing can stop an expression that has begun to search, and some take years for a short text. This
 * refuses the usual ones: a repeated group that repeats or chooses again, as in `(a+)+`, references to
 * a group, and more than a few repetitions.
 */
function isRisky(expression: string): boolean {
  if (/\\[1-9k]/.test(expression)) return true;
  // Signs without their meaning do not matter here, nor does the kind of a group.
  let rest = expression
    .replace(/\\.|\[(?:\\.|[^\]])*\]/g, 'x')
    .replace(/\(\?(?:<?[=!]|:|<\w+>)/g, '(');
  const group = /\(([^()]*)\)([*+]|\{\d+(?:,\d*)?\})?/;
  for (let found = group.exec(rest); found; found = group.exec(rest)) {
    const [whole, content = '', repeat = ''] = found;
    if (repeat !== '' && /[*+?{|]/.test(content)) return true;
    rest = rest.replace(whole, () => content + repeat);
  }
  return (rest.match(/[*+]|\{\d+,\d*\}/g)?.length ?? 0) > MAX_REPEATS;
}
