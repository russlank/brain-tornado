import MarkdownIt from 'markdown-it';

const parser = new MarkdownIt('commonmark', { maxNesting: Infinity }).enable([
  'table',
  'strikethrough',
]);
// Titles are parsed separately. Notes stay as they are written, so nothing in them needs parsing.
parser.core.ruler.disable('inline');
// Otherwise link definitions would disappear without a trace. As paragraphs they become notes.
parser.block.ruler.disable('reference');
// Links end up as plain text, which should show the address as it was written.
parser.normalizeLink = (url) => url;
parser.normalizeLinkText = (url) => url;

// Both functions throw a RangeError when the nesting exceeds the call stack.

export type Token = ReturnType<typeof parser.parse>[number];

export function parseBlocks(source: string): Token[] {
  return parser.parse(source, {});
}

export function parseInline(source: string): Token[] {
  const tokens: Token[] = [];
  parser.inline.parse(source, parser, {}, tokens);
  return tokens;
}
