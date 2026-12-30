import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { boundsOf, type Rect } from '../../src/geometry/index.ts';
import { DEFAULT_SPACING, layoutTree } from '../../src/layout/index.ts';

const IMAGES = 'docs/images';

const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

async function boxOf(page: Page, title: string) {
  const box = await node(page, title).locator('.bt-box').boundingBox();
  if (!box) throw new Error(`${title} is not visible.`);
  return box;
}

/** Starts a drag and leaves the pointer at a part of another idea. */
async function dragTo(page: Page, from: string, to: string, share: { x: number; y: number }) {
  const start = await boxOf(page, from);
  const end = await boxOf(page, to);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width * share.x, end.y + end.height * share.y, { steps: 5 });
  await expect(page.locator('.bt-drop > *')).not.toHaveCount(0);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`application, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await node(page, 'Vegetables').click();
    await page.keyboard.press('Shift+F2');
    await page.keyboard.type('Start with what is easy to grow.');
    await page.keyboard.press('Shift+F2');
    await page.keyboard.press('0');
    await page.screenshot({ path: `${IMAGES}/application-${colorScheme}.png` });
  });
}

test('drop places', async ({ page }) => {
  const places = [
    ['before', 'Herbs', 'Money', { x: 0.5, y: 0.1 }],
    ['child', 'Herbs', 'Money', { x: 0.5, y: 0.5 }],
    ['forbidden', 'What to grow', 'Beans', { x: 0.5, y: 0.5 }],
  ] as const;
  for (const [name, from, to, share] of places) {
    await page.goto('/');
    await dragTo(page, from, to, share);
    const { x, y } = await boxOf(page, 'Community garden');
    const clip = { x: x - 15, y: y - 20, width: 420, height: 275 };
    await page.screenshot({ path: `${IMAGES}/drop-${name}.png`, clip });
    await page.keyboard.press('Escape');
    await page.mouse.up();
  }
});

test('title editor', async ({ page }) => {
  await page.goto('/');
  await node(page, 'Herbs').dblclick();
  const { x, y } = await boxOf(page, 'Herbs');
  const clip = { x: x - 190, y: y - 95, width: 460, height: 175 };
  await page.screenshot({ path: `${IMAGES}/title-editor.png`, clip });
});

test('collapsed branch', async ({ page }) => {
  await page.goto('/');
  await node(page, 'What to grow').locator('.bt-toggle').click();
  await node(page, 'What to grow').click();
  const { x, y } = await boxOf(page, 'What to grow');
  const clip = { x: x - 145, y: y - 90, width: 460, height: 175 };
  await page.screenshot({ path: `${IMAGES}/collapsed.png`, clip });
});

test('exported file', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Export' }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'SVG as shown' }).click(),
  ]);
  await file.saveAs(`${IMAGES}/exported.svg`);
});

test('embedding example', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 980 });
  await page.goto('http://127.0.0.1:4174/examples/embedding/index.html');
  await expect(page.getByRole('treeitem')).toHaveCount(6);
  await page.screenshot({ path: `${IMAGES}/embedding.png` });
});

/** Drawn from the result of the real layout, so the picture cannot be wrong about it. */
test('layout bands', async () => {
  const children: Record<string, string[]> = {
    Garden: ['Herbs', 'Flowers', 'Money'],
    Herbs: ['Mint', 'Basil', 'Thyme'],
    Money: ['Tools', 'Grant'],
  };
  const size = { width: 84, height: 36 };
  const childrenOf = (id: string) => children[id] ?? [];
  const { boxes, edges } = layoutTree({ rootId: 'Garden', childrenOf, sizeOf: () => size });
  const box = (id: string) => boxes.get(id) as Rect;
  /** The band of a branch: the height of everything below its top node. */
  const branch = (id: string): string[] => [id, ...childrenOf(id).flatMap(branch)];
  const right = Math.max(...[...boxes.values()].map(({ x, width }) => x + width)) + 16;
  const bands = [...boxes.keys()].map((id) => {
    const { y, height } = boundsOf(branch(id).map(box));
    const { x } = box(id);
    const level =
      branch('Garden').indexOf(id) === 0 ? 0 : childrenOf('Garden').includes(id) ? 1 : 2;
    const fill = ['#eef2f8', '#d5e3f7', '#b5cef0'][level] ?? 'none';
    return `<rect x="${x - 10}" y="${y}" width="${right - x + 10 - level * 4}" height="${height}" rx="4" fill="${fill}"/>`;
  });
  const lines = edges.map(({ start, end }) => {
    const middle = (start.x + end.x) / 2;
    return `<path d="M${start.x} ${start.y}C${middle} ${start.y} ${middle} ${end.y} ${end.x} ${end.y}"/>`;
  });
  const nodes = [...boxes].map(
    ([id, { x, y, width, height }]) =>
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="10" fill="#fff" stroke="#26324a" stroke-width="1.5"/>` +
      `<text x="${x + width / 2}" y="${y + height / 2 + 5}">${id}</text>`,
  );
  const all = boundsOf(boxes.values());
  const view = { x: -24, y: all.y - 34, width: right + 48, height: all.height + 66 };
  const caption = (x: number, text: string) =>
    `<text x="${x + size.width / 2}" y="${all.y - 14}" fill="#566072" font-size="12">${text}</text>`;
  const level = size.width + DEFAULT_SPACING.level;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.x} ${view.y} ${view.width} ${view.height}" width="${view.width * 1.4}" font-family="system-ui, sans-serif" font-size="14" text-anchor="middle">`,
    `<rect x="${view.x}" y="${view.y}" width="${view.width}" height="${view.height}" fill="#fff"/>`,
    ...bands,
    `<g fill="none" stroke="#7d8aa0" stroke-width="2">${lines.join('')}</g>`,
    ...nodes,
    caption(0, 'level 1'),
    caption(level, 'level 2'),
    caption(2 * level, 'level 3'),
    '</svg>',
  ];
  await writeFile(`${IMAGES}/layout-bands.svg`, `${svg.join('\n')}\n`);
});
