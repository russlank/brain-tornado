import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { jsonCodec, markdownCodec } from '../../src/formats/index.ts';

const docs = readFileSync('docs/formats.md', 'utf8');

/** The first example in the given language. */
function example(language: string): string {
  const text = new RegExp(`^\`\`\`${language}\\n([^]*?)^\`\`\``, 'm').exec(docs)?.[1];
  if (text === undefined) throw new Error(`No example in ${language}`);
  return text;
}

test('the documented JSON file can be opened', () => {
  expect(jsonCodec.decode(example('json')).diagnostics).toEqual([]);
});

test('the documented Markdown file is what an export looks like', () => {
  const decoded = markdownCodec.decode(example('md'));
  expect(decoded.diagnostics).toEqual([]);
  const encoded = decoded.ok && markdownCodec.encode(decoded.document);
  expect(encoded && encoded.ok && encoded.text).toBe(example('md'));
});
