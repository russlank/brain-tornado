import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const diagram = (page: Page) => page.getByRole('tree');
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });
const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes' });

/** So far that a part of the sample is out of view. */
async function zoomIn(page: Page) {
  // The first frame fits the diagram into the view, and would undo an earlier zoom.
  await expect(page.locator('#zoom')).toHaveText(/^\d\d %$/);
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('+');
}

test.beforeEach(({ page }) => startWithSample(page));

test('the theme changes and is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const background = () =>
    page.evaluate(
      () => getComputedStyle(document.querySelector('header') as Element).backgroundColor,
    );
  const light = await background();
  await button(page, 'Theme: system').click();
  await expect(button(page, 'Theme: light')).toBeVisible();
  expect(await background()).toBe(light);
  await page.keyboard.press('Alt+t');
  await expect(button(page, 'Theme: dark')).toBeVisible();
  const dark = await background();
  expect(dark).not.toBe(light);
  await page.reload();
  await expect(button(page, 'Theme: dark')).toBeVisible();
  expect(await background()).toBe(dark);
});

test('notes open with the mark and the keyboard', async ({ page }) => {
  await expect(notes(page)).toBeHidden();
  await node(page, 'Herbs').click();
  await page.keyboard.press('Shift+F2');
  await page.keyboard.type('Basil');
  // The same key closes the panel and keeps the text.
  await page.keyboard.press('Shift+F2');
  await expect(notes(page)).toBeHidden();
  await expect(diagram(page)).toBeFocused();
  await node(page, 'Money').click();
  await node(page, 'Herbs').locator('.bt-notes').click();
  await expect(notes(page)).toBeFocused();
  await expect(notes(page)).toHaveValue('Basil');
  await button(page, 'Close notes').click();
  await expect(notes(page)).toBeHidden();
});

test('refused notes keep the panel open', async ({ page }) => {
  await page.keyboard.press('Shift+F2');
  await notes(page).fill('x'.repeat(1_000_001));
  await button(page, 'Close notes').click();
  await expect(page.locator('#status')).not.toBeEmpty();
  await expect(notes(page)).toBeVisible();
});

test('the help lists the keys and starts with the standard key', async ({ page }) => {
  await page.keyboard.press('F1');
  const help = page.getByRole('dialog', { name: 'Keys and gestures' });
  await expect(help).toBeVisible();
  await expect(help.getByText('Move out one level')).toBeVisible();
  await expect(help.getByText('#food|#garden')).toBeVisible();
  await help.getByRole('heading', { name: 'Mouse', exact: true }).scrollIntoViewIfNeeded();
  await expect(help.getByRole('heading', { name: 'Mouse', exact: true })).toBeInViewport();
  const content = page.getByRole('region', { name: 'All shortcuts' });
  expect(await content.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(diagram(page)).toBeFocused();
  await page.keyboard.press('?');
  await expect(help).toBeVisible();
});

test('the help tells what is running and where it comes from', async ({ page }) => {
  await page.keyboard.press('F1');
  const about = page.locator('#about');
  const repository = 'https://github.com/russlank/brain-tornado';
  const identity = about.getByRole('link', { name: /^\d+\.\d+\.\d+\S*( \([0-9a-f]{7}\))?$/ });
  await expect(identity).toBeInViewport();
  const { version } = JSON.parse(await readFile('package.json', 'utf8')) as { version: string };
  await expect(identity).toContainText(version);
  const shown = /\((.*)\)/.exec((await identity.textContent()) ?? '')?.[1];
  await expect(identity).toHaveAttribute(
    'href',
    shown
      ? new RegExp(`^${repository}/commit/${shown}[0-9a-f]{33}$`)
      : `${repository}/releases/tag/v${version}`,
  );
  const source = about.getByRole('link', { name: 'Source on GitHub' });
  await expect(source).toHaveAttribute('href', repository);
  // Another tab, so that the document stays open.
  for (const link of await about.getByRole('link').all()) {
    await expect(link).toHaveAttribute('target', '_blank');
  }
});

test('keys that are characters can be typed in a text field', async ({ page }) => {
  await page.keyboard.press('Shift+F2');
  await page.keyboard.type('Why? 1+1-0');
  await expect(notes(page)).toHaveValue('Why? 1+1-0');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('the status bar follows the selection, the document and the zoom', async ({ page }) => {
  const footer = page.locator('footer');
  await node(page, 'Herbs').click();
  await expect(footer).toContainText('Community garden › What to grow › Herbs');
  await expect(footer).toContainText('23 ideas · 4 levels');
  await node(page, 'Money').click({ modifiers: ['Shift'] });
  await expect(footer).toContainText('2 ideas selected');
  await page.keyboard.press('Control+d');
  await expect(footer).toContainText('28 ideas');
  await page.keyboard.press('Escape');
  await expect(footer).toContainText('Nothing selected');
  const before = parseInt((await page.locator('#zoom').textContent()) ?? '');
  await page.keyboard.press('-');
  await expect(page.locator('#zoom')).toHaveText(`${Math.round(before / 1.25)} %`);
});

test('the details show what the engine knows, and stay up to date', async ({ page }) => {
  await button(page, 'Document details').click();
  const details = page.locator('#details');
  const value = (name: string) =>
    details.locator('dt', { hasText: new RegExp(`^${name}$`) }).locator('+ dd');
  await expect(value('Version')).toHaveText(/^BrainTornado \d+\.\d+\.\d+\S*( \([0-9a-f]{7}\))?$/);
  await expect(value('Last change')).toHaveText(/^Opened at /);
  await expect(value('Recovery copy')).toHaveText('None');
  await button(page, 'Document details').click();
  await expect(details).toBeHidden();

  await node(page, 'Money').locator('.bt-toggle').click();
  await node(page, 'Herbs').click();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Alt+i');
  await expect(value('Ideas')).toHaveText('22, 19 shown');
  await expect(value('Undo')).toHaveText('Delete');
  await expect(value('Last change')).toHaveText(/^Delete, 2 ideas changed, at /);
  await expect(value('Recovery copy')).toHaveText(/^Stored on this device at /);
  await page.keyboard.press('Alt+i');
  await expect(details).toBeHidden();
});

test('the map can be switched off for good', async ({ page }) => {
  const map = page.locator('.bt-map');
  await zoomIn(page);
  await expect(map).toBeVisible();
  await page.keyboard.press('Alt+m');
  await expect(map).toBeHidden();
  await startWithSample(page);
  await zoomIn(page);
  await expect(map).toBeHidden();
  await button(page, 'Map').click();
  await expect(map).toBeVisible();
});

test('everything can be reached without a mouse', async ({ page }) => {
  await page.keyboard.press('Shift+F2');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+f');
  await page.keyboard.press('F6');
  await expect(notes(page)).toBeFocused();
  await page.keyboard.press('F6');
  await expect(button(page, 'Zoom out')).toBeFocused();
  await page.keyboard.press('F6');
  await expect(button(page, 'New')).toBeFocused();
  await page.keyboard.press('F6');
  await expect(diagram(page)).toBeFocused();
  await page.keyboard.press('Shift+F6');
  await expect(button(page, 'New')).toBeFocused();

  await page.keyboard.press('Control+e');
  await expect(button(page, 'Markdown')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  expect((await download).suggestedFilename()).toMatch(/\.svg$/);

  await page.keyboard.press('Alt+n');
  await expect(page.getByRole('treeitem')).toHaveCount(1);
});

test('the whole tree folds and unfolds level by level, by key and by button', async ({ page }) => {
  const ideas = page.getByRole('treeitem');
  const all = await ideas.count();
  await page.keyboard.press('Shift+C');
  await expect(ideas).toHaveCount(5);
  await expect(page.getByRole('treeitem', { name: 'Community garden' })).toBeInViewport();
  await expect(button(page, 'One level less')).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('e');
  await expect(ideas).not.toHaveCount(5);
  const two = await ideas.count();
  expect(two).toBeLessThan(all);
  await page.keyboard.press('c');
  await expect(ideas).toHaveCount(5);
  await button(page, 'One level more').click();
  await expect(ideas).toHaveCount(two);
  await page.keyboard.press('Shift+E');
  await expect(ideas).toHaveCount(all);
  // All levels of one branch; afterwards it opens one level at a time.
  await page.getByRole('treeitem', { name: 'What to grow', exact: true }).click();
  await page.keyboard.press('Shift+Space');
  await expect(ideas).toHaveCount(all - 6);
  await page.keyboard.press('Space');
  await expect(ideas).toHaveCount(all - 3);
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+Space');
  await expect(ideas).toHaveCount(all);
  await expect(button(page, 'One level more')).toHaveAttribute('aria-disabled', 'true');
});
