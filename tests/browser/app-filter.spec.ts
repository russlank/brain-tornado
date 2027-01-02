import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

const search = (page: Page) => page.getByRole('combobox', { name: 'Find ideas' });
const result = (page: Page) => page.locator('#find-result');
const filter = (page: Page) => page.locator('#find-filter');
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });
const shown = (page: Page) =>
  page
    .locator('[data-node-id]')
    .evaluateAll((nodes) => nodes.map((item) => item.getAttribute('aria-label')));

async function rename(page: Page, from: string, to: string) {
  await node(page, from).click();
  await page.keyboard.press('F2');
  await page.keyboard.type(to);
  await page.keyboard.press('Enter');
}

async function writeNotes(page: Page, title: string, notes: string) {
  await node(page, title).click();
  await page.keyboard.press('Shift+F2');
  await page.getByRole('textbox', { name: 'Notes' }).fill(notes);
  await page.keyboard.press('Shift+F2');
}

test.beforeEach(({ page }) => startWithSample(page));

test('shows only what is found, and everything again', async ({ page }) => {
  await node(page, 'What to grow').locator('.bt-toggle').click();
  await page.keyboard.press('Control+Shift+l');
  await expect(search(page)).toBeFocused();
  await expect(filter(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(node(page, 'Money')).toBeVisible();

  await page.keyboard.type('beans');
  await expect
    .poll(() => shown(page))
    .toEqual(['Community garden', 'What to grow', 'Vegetables', 'Beans']);
  await expect(result(page)).toHaveText('1 found, 4 of 23 ideas shown');
  await expect(node(page, 'Vegetables')).toHaveClass(/bt-on-the-way/);
  await expect(node(page, 'Beans')).not.toHaveClass(/bt-on-the-way/);
  // The third branch keeps its color, although it is the only one.
  await expect(node(page, 'Beans')).toHaveClass(/bt-branch-2/);

  // Enter goes to the match and leaves the keys to the ideas.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tree')).toBeFocused();
  await expect(page.locator('.bt-active')).toHaveAttribute('aria-label', 'Beans');

  await page.keyboard.press('Control+f');
  await page.keyboard.press('Escape');
  await expect(search(page)).toBeHidden();
  await expect(node(page, 'Money')).toBeVisible();
  // The selected idea stays in view, so its branch is no longer collapsed.
  await expect(node(page, 'Beans')).toBeVisible();
  await page.keyboard.press('Control+f');
  await expect(filter(page)).toHaveAttribute('aria-pressed', 'false');
});

test('finds tags in titles and notes, and notes can be left out', async ({ page }) => {
  await rename(page, 'Herbs', 'Herbs #food');
  await writeNotes(page, 'Money', 'Ask for #Food and #foodstamps');
  await page.keyboard.press('Control+f');
  await page.keyboard.type('#food');
  await expect(result(page)).toContainText('of 2');
  const suggested = page.locator('#find-tags option');
  await expect
    .poll(() =>
      suggested.evaluateAll((options) => options.map((option) => option.getAttribute('value'))),
    )
    .toEqual(['#food', '#foodstamps']);

  await filter(page).click();
  await expect(node(page, 'Money')).toBeVisible();
  const notes = page.getByRole('button', { name: 'Also search notes' });
  await notes.click();
  await expect(node(page, 'Money')).toHaveCount(0);
  await page.keyboard.press('Alt+o');
  await expect(notes).toHaveAttribute('aria-pressed', 'true');
  await expect(node(page, 'Money')).toBeVisible();
  // Also while the keyboard is in the tree, where it stays.
  await node(page, 'Money').click();
  await page.keyboard.press('Alt+o');
  await expect(node(page, 'Money')).toHaveCount(0);
  await expect(page.getByRole('tree')).toBeFocused();
  await expect(node(page, 'Herbs #food')).toBeVisible();
  await search(page).fill('#spring|#f');
  await expect(suggested.first()).toHaveAttribute('value', '#spring|#food');
  await search(page).fill('#spring|#food');
  await expect(node(page, 'Herbs #food')).toBeVisible();
  await search(page).fill('-#food');
  await expect(node(page, 'Herbs #food')).toHaveCount(0);
  await expect(node(page, 'Money')).toBeVisible();
});

test('a tag below a title filters with a click', async ({ page }) => {
  await writeNotes(page, 'Herbs', 'Cheap. #food #spring');
  await writeNotes(page, 'Beans', '#food');
  const tags = node(page, 'Herbs').locator('.bt-tag-label');
  await expect(tags).toHaveText(['#food', '#spring']);
  await expect(node(page, 'Herbs')).toHaveAttribute(
    'aria-description',
    'Has notes. Tags in the notes: #food, #spring',
  );
  await tags.first().click();
  await expect(search(page)).toHaveValue('#food');
  await expect(result(page)).toHaveText('2 found, 5 of 23 ideas shown');
  await expect(page.getByRole('tree')).toBeFocused();
  await page.locator('#find-close').click();
  await expect(node(page, 'Money')).toBeVisible();
});

test('a wrong expression says so and changes nothing', async ({ page }) => {
  await page.keyboard.press('Control+Shift+l');
  await search(page).fill('/^herbs$/');
  await expect(result(page)).toHaveText('1 found, 3 of 23 ideas shown');
  await search(page).fill('/(/');
  await expect(result(page)).toContainText('not correct');
  await expect(search(page)).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(() => shown(page)).toHaveLength(3);
});

test('editing goes on while ideas are hidden', async ({ page }) => {
  await page.keyboard.press('Control+Shift+l');
  await page.keyboard.type('"what to grow"');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move down' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  // A new idea stays, although it does not match.
  await page.keyboard.press('Tab');
  await page.keyboard.type('Mushrooms');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Mushrooms')).toBeVisible();
  await expect(result(page)).toHaveText('1 found, 3 of 24 ideas shown');

  await node(page, 'What to grow').click();
  await page.keyboard.press('Delete');
  await expect(page.locator('#status')).toHaveText(
    '6 hidden ideas were deleted, too. Undo brings everything back.',
  );
  await page.keyboard.press('Control+z');
  await expect(node(page, 'What to grow')).toBeVisible();
});

test('another document starts without a filter', async ({ page }) => {
  await page.keyboard.press('Control+Shift+l');
  await page.keyboard.type('herbs');
  await expect(result(page)).toContainText('1 found');
  await page.keyboard.press('Alt+n');
  await expect(filter(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(result(page)).toHaveText('0 found');
});
