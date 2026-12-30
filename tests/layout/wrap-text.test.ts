import { expect, test, vi } from 'vitest';
import { wrapText } from '../../src/layout/index.ts';

const widthOf = (text: string) => text.length;
const wrap = (text: string, maxWidth = 10, maxLines = 3) =>
  wrapText(text, widthOf, { maxWidth, maxLines });

test.each<[string, string, string[]]>([
  ['short text', 'one two', ['one two']],
  ['empty text', '', ['']],
  ['only spaces', '   ', ['']],
  ['spaces are the preferred break', 'one two three four', ['one two', 'three four']],
  ['repeated spaces', 'one   two', ['one two']],
  ['line breaks', 'one\ntwo\r\nthree', ['one', 'two', 'three']],
  ['a long word', 'abcdefghijklmno', ['abcdefghij', 'klmno']],
  ['text continues after a long word', 'a bcdefghijklmn op', ['a', 'bcdefghijk', 'lmn op']],
  [
    'a script without spaces',
    '竜巻のように考えを集めて整理する',
    ['竜巻のように考えを集', 'めて整理する'],
  ],
  ['too many lines', 'one two three four five six seven', ['one two', 'three four', 'five six…']],
  ['too many lines, no room for the ellipsis', 'a b c d e f g h', ['a b c d e', 'f g h']],
])('%s', (_name, text, lines) => {
  expect(wrap(text)).toEqual(lines);
});

test('the ellipsis fits into the last line', () => {
  expect(wrap('abcdefghijklmnopqrstuvwxyz', 5, 2)).toEqual(['abcde', 'fghi…']);
});

test('combined characters are not split', () => {
  // The family emoji is one character for the reader but eight code units long.
  const family = '👩‍👩‍👧';
  expect(wrap(family.repeat(3), 16)).toEqual([family.repeat(2), family]);
});

test('a character wider than the line does not cause an endless loop', () => {
  expect(wrap('abc', 0, 2)).toEqual(['a', '…']);
});

test('very long text is measured only as far as it is shown', () => {
  const measure = vi.fn(widthOf);
  wrapText('word '.repeat(2_000), measure, { maxWidth: 20, maxLines: 5 });
  expect(measure.mock.calls.length).toBeLessThan(60);
});
