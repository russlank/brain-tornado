import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { jsonCodec, markdownCodec } from '../../src/formats/index.ts';

const read = (name: string) =>
  readFileSync(new URL(`../../examples/documents/${name}`, import.meta.url), 'utf8');

test('the JSON sample opens and is saved again without any difference', () => {
  const source = read('product-launch.braintornado');
  const decoded = jsonCodec.decode(source);
  if (!decoded.ok) throw new Error(JSON.stringify(decoded.diagnostics));
  expect(decoded.diagnostics).toEqual([]);
  expect(decoded.document.size).toBe(18);
  expect(jsonCodec.encode(decoded.document)).toMatchObject({ ok: true, text: source });
});

test('the Markdown sample opens with the three changes that it announces', () => {
  const decoded = markdownCodec.decode(read('weekend-trip.md'));
  if (!decoded.ok) throw new Error(JSON.stringify(decoded.diagnostics));
  const codes = decoded.diagnostics.map(({ code }) => code);
  expect(codes).toEqual(['numbers-removed', 'formatting-removed', 'kept-as-source']);
  const { document } = decoded;
  const titles = document.childrenOf(document.rootId).map(({ title }) => title);
  expect(titles).toEqual(['Before we leave', 'On the way', 'Food 🍎']);
});
