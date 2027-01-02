import { expect, test, type Page } from '@playwright/test';
import { drawn, open, tree } from './diagram.ts';

const exportSvg = (page: Page, options = {}) =>
  page.evaluate((value) => window.editor.exportSvg(value), options);

/** Opens an exported file without the application. */
const openFile = (page: Page, text: string) =>
  page.goto(`data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`);

const TITLES = {
  root: 'Root & <branches> "quoted"',
  a: 'A long title that has to be wrapped because it is much wider than one line can be',
  a1: '竜巻のように考えを集めて整理する 😀',
  a2: 'عنوان طويل باللغة العربية يجب أن يلتف على أكثر من سطر',
  a3: 'many words '.repeat(200),
  b: 'control \u0001 \u001f \uffff \ud800 end',
  b1: '',
};

test('is a complete drawing without controls', async ({ page }) => {
  await open(page, tree({ root: ['a', 'b', 'c'], a: ['a1', 'a2', 'a3'], b: ['b1'] }, TITLES));
  await page.evaluate(() => {
    window.editor.view.select('a', 'b');
    window.editor.view.setCamera({ x: -900, y: 77, scale: 3 });
  });
  await drawn(page);
  const revision = await page.evaluate(() => window.session.revision);
  const { text, hiddenCount } = await exportSvg(page);
  expect([hiddenCount, await page.evaluate(() => window.session.revision)]).toEqual([0, revision]);
  expect(text).not.toMatch(/bt-|class=|style|tabindex|aria-|role=|data-|href|url\(|foreignObject/);

  // A strict XML reader accepts it.
  const problems = await page.evaluate((source) => {
    const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
    return parsed.querySelectorAll('parsererror').length;
  }, text);
  expect(problems).toBe(0);

  await openFile(page, text);
  await expect(page.locator('g > g')).toHaveCount(8);
  await expect(page.locator('path')).toHaveCount(7);
  await expect(page.locator('g > title').first()).toHaveText(TITLES.root);
  const outside = await page.evaluate(() => {
    const svg = document.documentElement as unknown as SVGSVGElement;
    const page = svg.getBoundingClientRect();
    const isInside = (inner: DOMRect, outer: DOMRect) =>
      inner.left >= outer.left - 1 &&
      inner.right <= outer.right + 1 &&
      inner.top >= outer.top - 1 &&
      inner.bottom <= outer.bottom + 1;
    const all = [...svg.querySelectorAll('path, g > rect, text')];
    const beyondPage = all.filter((item) => !isInside(item.getBoundingClientRect(), page));
    const beyondBox = [...svg.querySelectorAll('text')].filter((label) => {
      const box = label.parentElement?.querySelector('rect') as SVGRectElement;
      return (
        label.textContent !== '' &&
        !isInside(label.getBoundingClientRect(), box.getBoundingClientRect())
      );
    });
    return [beyondPage.length, beyondBox.length];
  });
  expect(outside).toEqual([0, 0]);
});

test('text stays in its box when the font is not available', async ({ page }) => {
  await open(page, tree({ root: ['a'] }, TITLES));
  const { text } = await exportSvg(page);
  const other = text.replaceAll(/font-family="[^"]*"/g, 'font-family="monospace"');
  expect(other).not.toBe(text);
  await openFile(page, other);
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('text')].map((label) => {
      const box = label.parentElement?.querySelector('rect') as SVGRectElement;
      return label.getBoundingClientRect().width - box.getBoundingClientRect().width;
    }),
  );
  expect(Math.max(...overflow)).toBeLessThan(0);
});

test('leaves out collapsed branches unless requested', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.editor.view.setCollapsed('a', true));
  const shown = await exportSvg(page);
  expect([shown.hiddenCount, shown.text.includes('>a1<')]).toEqual([3, false]);
  const all = await exportSvg(page, { includeHidden: true });
  expect([all.hiddenCount, all.text.includes('>a1<')]).toEqual([0, true]);
});

test('shows tags of notes, and only what the filter leaves', async ({ page }) => {
  const data = tree({ root: ['a', 'b'], a: ['a1'] }, { a: 'Way', a1: 'Herbs #food', b: 'Hidden' });
  const a1 = { ...data.nodes['a1'], notes: '#food #spring' };
  await open(page, { ...data, nodes: { ...data.nodes, a1 } } as typeof data);
  await page.evaluate(() => window.editor.view.setFilter(() => new Set(['a1'])));
  const { text, hiddenCount } = await exportSvg(page);
  expect(hiddenCount).toBe(1);
  expect(text).not.toMatch(/Hidden|data-|class=/);
  await openFile(page, text);
  const tag = page.locator('g > g > g');
  await expect(tag).toHaveText('#spring');
  const [card, label] = await Promise.all([
    tag.locator('xpath=../*[local-name()="rect"]').boundingBox(),
    tag.boundingBox(),
  ]);
  if (!card || !label) throw new Error('Something is not drawn.');
  expect(label.y).toBeGreaterThan(card.y);
  expect(label.y + label.height).toBeLessThan(card.y + card.height);
  await expect(page.locator('rect[stroke-opacity]')).toHaveCount(1);
  await expect(page.locator('tspan[fill]')).toHaveText('#food');
});
