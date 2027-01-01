import { expect, test } from 'vitest';
import { differenceOf } from '../../vscode/host/difference.ts';

function apply(before: string, after: string): string {
  const { start, end, replacement } = differenceOf(before, after);
  return before.slice(0, start) + replacement + before.slice(end);
}

test('replaces only the lines that differ', () => {
  const { start, end, replacement } = differenceOf('a\nb\nc\nd\n', 'a\nB\nX\nc\nd\n');
  expect([start, end, replacement]).toEqual([2, 4, 'B\nX\n']);
});

test('replaces nothing when both are equal', () => {
  const { start, end, replacement } = differenceOf('a\nb\n', 'a\nb\n');
  expect(end - start).toBe(0);
  expect(replacement).toBe('');
});

test('always leads to the new text', () => {
  const characters = ['a', 'b', '\n', '\r\n', '😀', '😁'];
  // All texts of up to three characters, which has every case of borders that touch or overlap.
  const texts = [''];
  for (let from = 0, length = 0; length < 3; length += 1) {
    const to = texts.length;
    for (const text of texts.slice(from, to)) texts.push(...characters.map((c) => text + c));
    from = to;
  }
  const wrong = texts.flatMap((before) =>
    texts.filter((after) => apply(before, after) !== after).map((after) => [before, after]),
  );
  expect(wrong).toEqual([]);
});
