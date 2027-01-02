import { expect, test } from 'vitest';
import { readQuery } from '../../src/core/index.ts';

test.each([
  ['#safety', 'Keep work #safety'],
  ['#SAFETY', '#safety, always'],
  ['#safety #files', '#files #safety'],
  // Simplified, the sign before the tag becomes the letters TM.
  ['#safety', 'BrainTornado™#safety'],
  ['#food|#garden', 'Buy #food'],
  ['#food|#garden', 'The #Garden'],
  ['#food | #garden', '#garden'],
  ['#a|#food|#garden', '#garden'],
  ['#food|plan', 'Plans'],
  ['#food|#garden #now', '#now #garden'],
  ['-#food|#garden', 'text'],
  // Only the beginning is typed.
  ['#food|', '#food'],
  ['#food|#', '#food'],
  // Without a tag, it is a sign like others.
  ['a|b', 'a|b'],
  ['two words', 'words, and two of them'],
  ['"two words"', 'two\n words'],
  ['"two wor', 'two words'],
  ['garden -#done', 'A garden #done-soon'],
  ['-#done', 'Anything'],
  ['-', 'a - b'],
  ['#12', 'No. #12'],
  ['"#safe"', '#safety'],
  [String.raw`/v\d+/`, 'V12'],
  ['/^café$/', 'first\ncafe\nlast'],
  [String.raw`/a\/b c/`, 'a/b c'],
  ['/(one|two) plans?/', 'two plan'],
  [String.raw`/\d{4}-\d{2}-\d{2}/`, '2027-01-02'],
  ['-/x/ plan', 'plan'],
  // Not expressions, because nothing or something else follows.
  ['/home', 'in /home/me'],
  ['/home/me', 'in /home/me'],
])('%s finds %j', (query, text) => expect(readQuery(query).matches([text])).toBe(true));

test.each([
  ['#safety', '#safetynet'],
  ['#safe', '#safety'],
  ['#safety', 'safety'],
  ['#safety #files', '#safety'],
  ['#food|#garden', '#gardening and food'],
  ['#food|#garden #now', '#food'],
  ['#food|#garden -#done', '#food #done'],
  ['-#food|#garden', '#garden'],
  ['#food|', 'text'],
  ['#food|#', '#garden'],
  ['a|b', 'a'],
  ['"two words"', 'words two'],
  ['garden -#done', 'A garden #done'],
  [String.raw`/v\d+/`, 'version'],
  ['-/x/ plan', 'plan x'],
  ['', 'text'],
  ['  ', 'text'],
])('%j does not find %j', (query, text) => expect(readQuery(query).matches([text])).toBe(false));

test.each(['/(/', '/[/', `/${'a'.repeat(201)}/`])('an expression that is wrong: %s', (text) => {
  const query = readQuery(`plan ${text}`);
  expect(query.problem).toContain('between / and /');
  expect(query.matches(['plan'])).toBe(false);
});

test.each([
  '(a+)+b',
  '(a|a)*b',
  '(?:(a+)c?)+b',
  '((a*)b)*c',
  '(a{1,9}){9}',
  String.raw`(a)\1`,
  'a*a*a*b',
])('an expression that could take years is refused: %s', (text) =>
  expect(readQuery(`/${text}/`).problem).toContain('very long'),
);

test('accepted expressions are fast in long texts', () => {
  const line = 'a'.repeat(1_000);
  const start = performance.now();
  expect(readQuery('/a*a*b/').matches([line])).toBe(false);
  expect(readQuery(String.raw`/(?:ab)+c|[(*+]+x/`).matches([line.repeat(10)])).toBe(false);
  expect(performance.now() - start).toBeLessThan(5_000);
});
