import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { boundsOf, type Rect } from '../../src/geometry/index.ts';
import { DEFAULT_SPACING, layoutTree } from '../../src/layout/index.ts';
import { boxOf, dragTo, IMAGES, node } from './helpers.ts';
import { startWithSample } from '../browser/sample.ts';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`application, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await startWithSample(page);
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
    await startWithSample(page);
    await dragTo(page, from, to, share);
    const { x, y } = await boxOf(page, 'Community garden');
    const clip = { x: x - 15, y: y - 20, width: 420, height: 275 };
    await page.screenshot({ path: `${IMAGES}/drop-${name}.png`, clip });
    await page.keyboard.press('Escape');
    await page.mouse.up();
  }
});

test('title editor', async ({ page }) => {
  await startWithSample(page);
  await node(page, 'Herbs').dblclick();
  const { x, y } = await boxOf(page, 'Herbs');
  const clip = { x: x - 190, y: y - 95, width: 460, height: 175 };
  await page.screenshot({ path: `${IMAGES}/title-editor.png`, clip });
});

test('collapsed branch', async ({ page }) => {
  await startWithSample(page);
  await node(page, 'What to grow').locator('.bt-toggle').click();
  await node(page, 'What to grow').click();
  const { x, y } = await boxOf(page, 'What to grow');
  const clip = { x: x - 145, y: y - 90, width: 460, height: 175 };
  await page.screenshot({ path: `${IMAGES}/collapsed.png`, clip });
});

/** Shown by chats beside a link to the application, so it is delivered with it. */
test('link preview', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await startWithSample(page);
  await page.keyboard.press('Escape');
  const corner = await boxOf(page, 'Community garden');
  const top = await boxOf(page, 'Ask the city about unused land');
  const right = await boxOf(page, 'Evening meeting in March');
  const bottom = await boxOf(page, 'Small yearly fee');
  const clip = {
    x: corner.x - 14,
    y: top.y - 14,
    width: right.x + right.width - corner.x + 28,
    height: bottom.y + bottom.height - top.y + 28,
  };
  const diagram = (await page.screenshot({ clip })).toString('base64');
  const icon = await readFile('src/app/icon.svg', 'base64');
  await page.setContent(`
    <style>
      body { display: flex; align-items: center; gap: 44px; box-sizing: border-box; margin: 0;
        width: 1200px; height: 630px; padding: 0 44px; color: #fff;
        font-family: system-ui, sans-serif; background: linear-gradient(135deg, #0d9488, #1f5fd6); }
      .text { flex: 1; }
      .icon { width: 104px; border-radius: 26px; box-shadow: 0 0 0 4px #fff; }
      h1 { margin: 30px 0 14px; font-size: 62px; }
      p { margin: 0 0 14px; font-size: 29px; line-height: 1.4; }
      .diagram { height: 542px; border-radius: 20px; box-shadow: 0 12px 40px rgb(0 0 0 / 35%); }
    </style>
    <div class="text">
      <img class="icon" src="data:image/svg+xml;base64,${icon}">
      <h1>BrainTornado</h1>
      <p><b>Brainstorm your ideas quickly.</b></p>
      <p>Organize, take notes, make plans.<br>In your browser, without an account.</p>
    </div>
    <img class="diagram" src="data:image/png;base64,${diagram}">`);
  await page.screenshot({ path: 'src/app/link-preview.jpg', quality: 88, scale: 'css' });
});

test('icons of the installed application', async ({ page }) => {
  const icon = await readFile('src/app/icon.svg', 'utf8');
  // Systems that shape icons themselves get a full square; `share` is what the logo fills of it.
  for (const [name, size, share] of [
    ['icon-192', 192, 1],
    ['icon-512', 512, 1],
    ['icon-maskable-512', 512, 0.8],
    ['icon-apple-180', 180, 0.9],
  ] as const) {
    const isSquare = share < 1;
    await page.setContent(`
      <style>
        html { width: ${size}px; height: ${size}px; }
        body { margin: 0; ${isSquare ? 'background: linear-gradient(135deg, #0d9488, #1f5fd6);' : ''} }
        svg { display: block; width: ${size * share}px; margin: ${(size * (1 - share)) / 2}px; }
        ${isSquare ? 'rect { fill: none; }' : ''}
      </style>${icon}`);
    await page.screenshot({
      path: `src/app/icons/${name}.png`,
      clip: { x: 0, y: 0, width: size, height: size },
      omitBackground: true,
      scale: 'css',
    });
  }
});

test('exported file', async ({ page }) => {
  await startWithSample(page);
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
