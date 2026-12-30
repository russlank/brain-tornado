import { expect, test, type Page } from '@playwright/test';

const search = (page: Page) => page.getByRole('searchbox', { name: 'Find ideas' });
const result = (page: Page) => page.locator('#search-result');
const expectActive = (page: Page, title: string) =>
  expect(page.locator('.bt-active')).toHaveAttribute('aria-label', title);
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

test.beforeEach(({ page }) => page.goto('/'));

test('goes through the matches in titles and notes', async ({ page }) => {
  await node(page, 'Herbs').click();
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
  await expect(search(page)).toHaveValue('');
  await expect(result(page)).toBeEmpty();
  await expect(page.getByRole('tree')).toBeFocused();
});

test('shows matches that are collapsed or out of view', async ({ page }) => {
  await node(page, 'What to grow').locator('.bt-toggle').click();
  await expect(node(page, 'Beans')).toHaveCount(0);
  for (let i = 0; i < 6; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();
  await search(page).fill('beans');
  await expect(result(page)).toHaveText('1 found');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Beans').locator('.bt-box')).toBeInViewport({ ratio: 0.99 });
});
