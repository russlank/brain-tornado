import { expect, test, type Page } from '@playwright/test';

let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
});

test.afterEach(() => expect(errors).toEqual([]));

const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

test('shows the whole sample document', async ({ page }) => {
  await expect(page.getByRole('treeitem')).toHaveCount(23);
  await expect(page.locator('.bt-edge')).toHaveCount(22);
  await expect(page.getByText(/^Version \d+\.\d+\.\d+$/)).toBeVisible();
  const workspace = await page.locator('#workspace').boundingBox();
  for (const item of await page.getByRole('treeitem').all()) {
    const box = await item.boundingBox();
    expect(box && workspace && box.x >= workspace.x && box.y >= workspace.y).toBe(true);
    expect(
      box &&
        workspace &&
        box.x + box.width <= workspace.x + workspace.width &&
        box.y + box.height <= workspace.y + workspace.height,
    ).toBe(true);
  }
});

test('the view buttons work', async ({ page }) => {
  const width = async () => (await node(page, 'Community garden').boundingBox())?.width ?? 0;
  const fitted = await width();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(width).toBeCloseTo(fitted * 1.25, 0);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(width).toBeCloseTo(fitted / 1.25, 0);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect.poll(width).toBeCloseTo(fitted, 0);
});

test('a branch collapses and expands', async ({ page }) => {
  const money = node(page, 'Money');
  await money.locator('.bt-toggle').click();
  await expect(money).toHaveAttribute('aria-expanded', 'false');
  await expect(money.locator('.bt-toggle')).toHaveText('3');
  await expect(node(page, 'Apply for a grant')).toHaveCount(0);
  await money.locator('.bt-toggle').click();
  await expect(node(page, 'Apply for a grant')).toBeVisible();
});

test('loads nothing from other servers', async ({ page, baseURL }) => {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  await page.reload();
  await expect(page.getByRole('treeitem')).toHaveCount(23);
  expect(urls.filter((url) => !url.startsWith(`${baseURL}/`) && url !== 'data:,')).toEqual([]);
});
