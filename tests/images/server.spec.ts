import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test, type Frame, type Page } from '@playwright/test';
import type { DocumentData } from '../../src/index.ts';
import { IMAGES } from './helpers.ts';

/** The server of tests/browser/playwright.config.ts, and the folder that it uses. */
const SERVER = 'http://127.0.0.1:4175';
const FOLDER = 'dist/server-test-data';
const NAME = 'summer-party';

const DOCUMENT: DocumentData = {
  documentId: NAME,
  rootId: 'party',
  nodes: {
    party: { id: 'party', title: 'Summer party', children: ['place', 'food', 'helpers'] },
    place: { id: 'place', title: 'Place', children: ['library'] },
    library: { id: 'library', title: 'Library garden', children: [] },
    food: { id: 'food', title: 'Food', children: ['grill'] },
    grill: { id: 'grill', title: 'Borrow a grill', children: [] },
    helpers: { id: 'helpers', title: 'Helpers', children: [] },
  },
};

const idea = (window: Frame, title: string) =>
  window.getByRole('treeitem', { name: title, exact: true });
const expectSaved = (window: Frame) =>
  expect(window.locator('#state')).toHaveText(`“${NAME}” is saved on the server`);

/** Two pages of the example beside each other, as if they were two windows. */
async function openTwice(page: Page): Promise<[Frame, Frame]> {
  await page.goto(`${SERVER}/examples/server/index.html?document=${NAME}`);
  const frame = `<iframe src="${page.url()}"></iframe>`;
  await page.setContent(`
    <style>
      body { margin: 0; display: flex; gap: 16px; padding: 16px; background: #cfd6e0; }
      iframe { flex: 1; height: 348px; border: 0; border-radius: 8px; background: white; }
    </style>
    ${frame}${frame}`);
  const [left, right] = page.mainFrame().childFrames();
  if (!left || !right) throw new Error('A window is missing.');
  for (const window of [left, right]) await expectSaved(window);
  return [left, right];
}

async function rename(page: Page, window: Frame, from: string, to: string): Promise<void> {
  await idea(window, from).click();
  await page.keyboard.press('F2');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(to);
  await page.keyboard.press('Enter');
}

test('server example', async ({ page }) => {
  await mkdir(FOLDER, { recursive: true });
  await writeFile(`${FOLDER}/${NAME}.json`, JSON.stringify({ revision: 0, document: DOCUMENT }));
  await page.setViewportSize({ width: 1100, height: 380 });
  const [left, right] = await openTwice(page);

  await idea(left, 'Food').click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Ice cream');
  await page.keyboard.press('Enter');
  await expect(idea(right, 'Ice cream')).toBeVisible();
  await idea(right, 'Helpers').click();
  await expectSaved(left);
  await page.screenshot({ path: `${IMAGES}/server-two-windows.png` });

  // The right window cannot send for a while, and meanwhile the left one is faster.
  await page.route('**/commands', (route) =>
    route.request().frame() === right ? route.abort() : route.continue(),
  );
  await rename(page, right, 'Helpers', 'Volunteers');
  await expect(right.locator('#state')).toContainText('Edits that wait here: 1');
  await rename(page, left, 'Helpers', 'Who helps');
  await expectSaved(left);
  await page.unroute('**/commands');
  await expect(right.locator('#message')).toContainText('could not be repeated');
  await expectSaved(right);
  await page.screenshot({ path: `${IMAGES}/server-conflict.png` });
});
