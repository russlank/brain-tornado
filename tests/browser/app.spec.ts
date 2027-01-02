import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await startWithSample(page);
});

test.afterEach(() => expect(errors).toEqual([]));

const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

test('starts with one idea, ready for typing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  await expect(page.locator('.bt-active')).toHaveAttribute('aria-label', 'New idea');
  await expect(page.locator('#document-state')).toBeHidden();
  await page.keyboard.press('F2');
  await page.keyboard.type('Party');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Food');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Food')).toHaveAttribute('aria-level', '2');
});

test('shows the whole sample document', async ({ page }) => {
  await expect(page.getByRole('treeitem')).toHaveCount(23);
  await expect(page.locator('.bt-edge')).toHaveCount(22);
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

test('has a picture and a text for previews of links', async ({ page, request }) => {
  const contentOf = (property: string) =>
    page.locator(`meta[property="${property}"]`).getAttribute('content');
  expect(await contentOf('og:description')).toBeTruthy();
  const image = (await contentOf('og:image')) ?? '';
  // Chats need the full address, which only a server can know. The one in our image fills it in.
  if (process.env.APP_URL) expect(image).toMatch(/^http:\/\/127\.0\.0\.1:8080\/assets\//);
  const response = await request.get(new URL(image, page.url()).href);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toBe('image/jpeg');
});

test('loads nothing from other servers', async ({ page, baseURL }) => {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  await startWithSample(page);
  expect(urls.filter((url) => !url.startsWith(`${baseURL}/`) && url !== 'data:,')).toEqual([]);
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const titleField = (page: Page) => page.getByRole('textbox', { name: 'Title' });
const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes' });

test('every edit button works, and undo brings everything back', async ({ page }) => {
  await node(page, 'Money').click();
  const items = page.getByRole('treeitem');

  await button(page, 'Add child').click();
  await expect(titleField(page)).toBeFocused();
  await page.keyboard.type('Child');
  // Clicking a button keeps the title that is being typed.
  await button(page, 'Add sibling').click();
  await expect(titleField(page)).toBeFocused();
  await page.keyboard.type('Sibling');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Child')).toHaveAttribute('aria-posinset', '4');
  await expect(node(page, 'Sibling')).toHaveAttribute('aria-posinset', '5');

  await button(page, 'Rename').click();
  await page.keyboard.type('Renamed');
  await page.keyboard.press('Enter');
  await button(page, 'Move up').click();
  await expect(node(page, 'Renamed')).toHaveAttribute('aria-posinset', '4');
  await button(page, 'Move down').click();
  await expect(node(page, 'Renamed')).toHaveAttribute('aria-posinset', '5');
  await button(page, 'Duplicate').click();
  await expect(node(page, 'Renamed')).toHaveCount(2);
  await button(page, 'Delete').click();
  await expect(node(page, 'Renamed')).toHaveCount(1);
  await expect(items).toHaveCount(25);

  for (let i = 0; i < 7; i++) await button(page, 'Undo').click();
  await expect(items).toHaveCount(23);
  await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Redo').click();
  await expect(node(page, 'Child')).toBeVisible();

  await node(page, 'Money').click();
  await button(page, 'Collapse').click();
  await expect(node(page, 'Money')).toHaveAttribute('aria-expanded', 'false');
});

test('buttons show when they are unavailable, and then do nothing', async ({ page }) => {
  const unavailable = () =>
    page
      .locator('[data-action][aria-disabled="true"]:visible')
      .evaluateAll((all) => all.map((item) => item.getAttribute('aria-label')));
  expect(await unavailable()).toEqual([
    'Undo',
    'Redo',
    'Duplicate',
    'Delete',
    'Change arrows',
    'Move up',
    'Move down',
    'Move out',
    'Move in',
    'One level more',
  ]);
  // Forced, because Playwright would wait until the button is available.
  await button(page, 'Delete').click({ force: true });
  await expect(page.getByRole('treeitem')).toHaveCount(23);
  await page.keyboard.press('Escape');
  expect(await unavailable()).toHaveLength(15);
  await button(page, 'Show notes').click();
  await expect(notes(page)).toBeDisabled();
});

test('references can be added and changed with the buttons', async ({ page }) => {
  const path = page.locator('#path');
  await node(page, 'Herbs').click();
  await button(page, 'Add reference').click();
  await node(page, 'Small yearly fee').click();
  await expect(path).toHaveText('Herbs → Small yearly fee');
  await button(page, 'Change arrows').click();
  await button(page, 'Change arrows').click();
  await expect(path).toHaveText(/ ↔ /);
  await button(page, 'Delete').click();
  await expect(path).toHaveText(/ › (Herbs|Small yearly fee)$/);
  await expect(button(page, 'Change arrows')).toHaveAttribute('aria-disabled', 'true');
});

test('the edit buttons work with the keyboard', async ({ page }) => {
  await expect(button(page, 'Undo')).toHaveAttribute('title', /^Undo \((Ctrl|Cmd)\+Z\)$/);
  await node(page, 'Herbs').click();
  await button(page, 'Delete').focus();
  await page.keyboard.press('Enter');
  await expect(node(page, 'Herbs')).toHaveCount(0);
  await expect(button(page, 'Delete')).toBeFocused();
});

test('edits notes of the active idea, one undo step each', async ({ page }) => {
  await node(page, 'Herbs').click();
  await page.keyboard.press('Shift+F2');
  await expect(notes(page)).toBeFocused();
  await notes(page).fill('Basil\nMint');
  // Selecting another idea keeps the text with the first one.
  await node(page, 'Money').click();
  await expect(notes(page)).toHaveValue('');
  await expect(node(page, 'Herbs').locator('.bt-notes')).toHaveCount(1);
  await node(page, 'Herbs').click();
  await expect(notes(page)).toHaveValue('Basil\nMint');
  await notes(page).press('End');
  await page.keyboard.type(' and more');
  await page.keyboard.press('Escape');
  await expect(notes(page)).toHaveValue('Basil\nMint');
  await expect(page.getByRole('tree')).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(notes(page)).toHaveValue('');
  await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
});

test('notes that are refused stay with their idea', async ({ page }) => {
  await node(page, 'Herbs').click();
  await page.keyboard.press('Shift+F2');
  const long = 'x'.repeat(100_001);
  await notes(page).fill(long);
  await node(page, 'Money').click();
  await expect(page.locator('#status')).toContainText('longer than');
  await expect(node(page, 'Herbs')).toHaveAttribute('aria-selected', 'true');
  await expect(notes(page)).toHaveValue(long);
  await notes(page).fill('Basil');
  await node(page, 'Money').click();
  await expect(notes(page)).toHaveValue('');
  await expect(node(page, 'Herbs').locator('.bt-notes')).toHaveCount(1);
});

for (const action of ['Rename', 'Add child']) {
  test(`shows why an edit was refused: ${action}`, async ({ page }) => {
    await button(page, action).click();
    await titleField(page).fill('x'.repeat(10_001));
    await page.keyboard.press('Enter');
    await expect(page.locator('#status')).not.toBeEmpty();
    await titleField(page).fill('Garden');
    await page.keyboard.press('Enter');
    await expect(page.locator('#status')).toBeEmpty();
    await expect(node(page, 'Garden')).toBeVisible();
  });
}

test('fits a small screen', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 700 });
  await button(page, 'Notes').click();
  await button(page, 'Fit').click();
  await expect(notes(page)).toBeInViewport({ ratio: 1 });
  await expect(node(page, 'Community garden')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});
