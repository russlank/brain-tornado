import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

const search = (page: Page) => page.getByRole('searchbox', { name: 'Find ideas' });
const result = (page: Page) => page.locator('#find-result');
const expectActive = (page: Page, title: string) =>
  expect(page.locator('.bt-active')).toHaveAttribute('aria-label', title);
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

test.beforeEach(({ page }) => startWithSample(page));

test('goes through the matches in titles and notes', async ({ page }) => {
  await node(page, 'Herbs').click();
  await page.keyboard.press('Shift+F2');
  await page.getByRole('textbox', { name: 'Notes' }).fill('Ask the library for seeds');
  await page.keyboard.press('Control+f');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('LIBRARY');
  await expect(result(page)).toHaveText('2 of 2');
  await expectActive(page, 'Herbs');

  await page.keyboard.press('Enter');
  await expectActive(page, 'Poster at the library');
  await expect(result(page)).toHaveText('1 of 2');
  await page.keyboard.press('Shift+Enter');
  await expectActive(page, 'Herbs');
  await expect(search(page)).toBeFocused();

  await search(page).fill('nothing like this');
  await expect(result(page)).toHaveText('0 found');
  await page.keyboard.press('Enter');
  await expectActive(page, 'Herbs');

  await page.keyboard.press('Escape');
  await expect(search(page)).toBeHidden();
  await expect(page.getByRole('tree')).toBeFocused();
});

test('goes backwards and around the end', async ({ page }) => {
  await page.keyboard.press('Control+f');
  await search(page).fill('the');
  const visit = async (key: string, title: string, position: string) => {
    await page.keyboard.press(key);
    await expectActive(page, title);
    await expect(result(page)).toHaveText(position);
  };
  await visit('Enter', 'Ask the city about unused land', '1 of 5');
  await visit('Enter', 'Invite the neighborhood', '2 of 5');
  await visit('Shift+Enter', 'Ask the city about unused land', '1 of 5');
  await visit('Shift+Enter', 'Watering plan for the summer', '5 of 5');
  await visit('Enter', 'Ask the city about unused land', '1 of 5');
});

test('shows matches that are collapsed or out of view', async ({ page }) => {
  await node(page, 'What to grow').locator('.bt-toggle').click();
  await expect(node(page, 'Beans')).toHaveCount(0);
  for (let i = 0; i < 6; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.keyboard.press('Control+f');
  await search(page).fill('beans');
  await expect(result(page)).toHaveText('1 found');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Beans').locator('.bt-box')).toBeInViewport({ ratio: 0.99 });
});

test('goes on with the standard keys after the bar was closed', async ({ page }) => {
  // Without a text there is nothing to go on with, so the bar opens.
  await page.keyboard.press('F3');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('the');
  await page.keyboard.press('Escape');
  await page.keyboard.press('F3');
  await expectActive(page, 'Ask the city about unused land');
  await page.keyboard.press('Control+g');
  await expectActive(page, 'Invite the neighborhood');
  await page.keyboard.press('Shift+F3');
  await expectActive(page, 'Ask the city about unused land');
  await page.keyboard.press('Control+Shift+g');
  await expectActive(page, 'Watering plan for the summer');
  await expect(search(page)).toBeHidden();
  await page.keyboard.press('Control+f');
  await expect(search(page)).toHaveValue('the');
  await expect(result(page)).toHaveText('5 of 5');
});

test('a match never hides behind the bar', async ({ page }) => {
  // The first frame fits the diagram into the view, and would undo an earlier zoom.
  await expect(page.locator('#zoom')).toHaveText(/^\d\d %$/);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('+');
  await page.keyboard.press('Control+f');
  await search(page).fill('ask the city');
  await page.keyboard.press('Enter');
  await expectActive(page, 'Ask the city about unused land');
  await expect
    .poll(async () => {
      const bar = await page.locator('#find-bar').boundingBox();
      const box = await page.locator('.bt-active .bt-box').boundingBox();
      return bar && box && box.y >= bar.y + bar.height;
    })
    .toBe(true);
});

test('finds the labels of references, also collapsed or out of view', async ({ page }) => {
  const path = page.locator('#path');
  await node(page, 'Herbs').click();
  await page.keyboard.press('F2');
  await page.keyboard.type('What it needs');
  await page.keyboard.press('Enter');
  await node(page, 'People').locator('.bt-toggle').click();
  for (let i = 0; i < 6; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();

  await page.keyboard.press('Control+f');
  await search(page).fill('NEEDS');
  // The idea is still selected, so the search goes on from there.
  await expect(result(page)).toHaveText('2 of 2');
  await page.keyboard.press('Enter');
  await expect(path).toHaveText('Watering plan for the summer → Water connection nearby: needs');
  await expect(result(page)).toHaveText('1 of 2');
  await expect(page.locator('.bt-reference.bt-selected text')).toBeInViewport({ ratio: 0.99 });

  await page.keyboard.press('Enter');
  await expectActive(page, 'What it needs');
  await expect(result(page)).toHaveText('2 of 2');
  await page.keyboard.press('Shift+Enter');
  await expect(path).toContainText(': needs');
  await expect(result(page)).toHaveText('1 of 2');
});
