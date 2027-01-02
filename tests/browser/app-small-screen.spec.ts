import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

const PHONE = { width: 390, height: 760 };
const PHONE_ON_ITS_SIDE = { width: 800, height: 360 };

test.use({ hasTouch: true, viewport: PHONE });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const idea = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true });
const menu = (page: Page) => page.getByRole('toolbar', { name: 'Tools' });

test('a tree can be made with taps and typing only', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Rename').tap();
  await page.keyboard.type('Trip');
  await button(page, 'Add child').tap();
  await page.keyboard.type('Train');
  await button(page, 'Add sibling').tap();
  await page.keyboard.type('Hotel');
  await page.keyboard.press('Enter');
  for (const title of ['Trip', 'Train', 'Hotel']) await expect(idea(page, title)).toBeVisible();
  await button(page, 'Delete').tap();
  await expect(idea(page, 'Hotel')).toHaveCount(0);
  await button(page, 'Undo').tap();
  await expect(idea(page, 'Hotel')).toBeVisible();
});

test('the menu has everything else, with names', async ({ page }) => {
  await startWithSample(page);
  await idea(page, 'Beans').tap();
  await expect(menu(page)).toHaveCount(0);
  await button(page, 'Menu').tap();
  for (const name of ['New', 'Open', 'Save', 'Export', 'Duplicate', 'Zoom in', 'Help']) {
    await expect(menu(page).getByRole('button', { name, exact: true })).toHaveCount(1);
  }
  // Moving often takes several steps, so the menu stays. Others close it.
  await button(page, 'Move up').tap();
  await expect(button(page, 'Move up')).toHaveAttribute('aria-disabled', 'true');
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('button', { name: 'Duplicate' }).tap();
  await expect(menu(page)).toHaveCount(0);
  await expect(idea(page, 'Beans')).toHaveCount(2);

  await button(page, 'Menu').tap();
  await button(page, 'Export').tap();
  await Promise.all([page.waitForEvent('download'), button(page, 'Markdown').tap()]);
  await expect(menu(page)).toHaveCount(0);
});

test('the layout follows the size of the window', async ({ page }) => {
  await startWithSample(page);
  await expect(button(page, 'Menu')).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 700 });
  await expect(button(page, 'Menu')).toHaveCount(0);
  await expect(button(page, 'Save')).toBeVisible();
  await expect(page.locator('footer').getByRole('button', { name: 'Zoom in' })).toBeVisible();
  // Each name once; otherwise a bar of the other layout would be there too.
  await expect(button(page, 'Undo')).toHaveCount(1);
  await page.setViewportSize(PHONE_ON_ITS_SIDE);
  await expect(button(page, 'Menu')).toBeVisible();
});

test('notes open for reading without a keyboard, and for writing with it', async ({ page }) => {
  await startWithSample(page);
  const notes = page.getByRole('textbox', { name: 'Notes' });
  await idea(page, 'Beans').tap();
  await button(page, 'Notes').tap();
  await expect(notes).toBeFocused();
  await notes.fill('Climb on poles');
  await button(page, 'Close notes').tap();
  await button(page, 'Notes').tap();
  // Saving the text must not move the button away from the finger.
  await expect(notes).toHaveValue('Climb on poles');
  await expect(notes).not.toBeFocused();
});

for (const [name, size] of [
  ['upright', PHONE],
  ['on its side', PHONE_ON_ITS_SIDE],
  ['small', { width: 320, height: 568 }],
] as const) {
  test(`buttons are large enough for a finger on a phone ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await startWithSample(page);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(size.width);
    const expectLarge = async () => {
      for (const control of await page.locator('button:visible').all()) {
        const box = await control.boundingBox();
        const label = (await control.getAttribute('aria-label')) ?? '';
        expect(Math.min(box?.width ?? 0, box?.height ?? 0), label).toBeGreaterThanOrEqual(38);
      }
    };
    await expectLarge();
    const icon = await button(page, 'Delete').locator('.icon').boundingBox();
    expect(icon?.width).toBeGreaterThanOrEqual(24);
    await button(page, 'Menu').tap();
    await expectLarge();
    const report = button(page, 'Document details');
    await report.scrollIntoViewIfNeeded();
    await expect(report).toBeInViewport({ ratio: 1 });
  });
}

test('the title that is typed stays above a keyboard on the screen', async ({ page }) => {
  await startWithSample(page);
  await idea(page, 'Small yearly fee').tap();
  await button(page, 'Rename').tap();
  const field = page.getByRole('textbox', { name: 'Title' });
  await expect(field).toBeFocused();
  // No browser shows a keyboard in a test, so the page is told that one covers the lower half.
  await page.evaluate(() => {
    const view = window.visualViewport;
    if (!view) throw new Error('This browser does not tell what is visible.');
    Object.defineProperty(view, 'height', { value: 380, configurable: true });
    view.dispatchEvent(new Event('resize'));
  });
  await expect
    .poll(async () => {
      const [box, bar] = [await field.boundingBox(), await page.locator('#edit-bar').boundingBox()];
      return box && bar && box.y > 0 && box.y + box.height <= bar.y && bar.y + bar.height <= 381;
    })
    .toBe(true);
  // Safari would enlarge the page for smaller letters.
  const letters = await field.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (isTouch) expect(letters).toBeGreaterThanOrEqual(16);
});

test('a tap at the edge of a tag still means the tag', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Shift+F2');
  await page.getByRole('textbox', { name: 'Notes' }).fill('#food');
  await page.keyboard.press('Shift+F2');
  const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  test.skip(!isTouch, 'this browser does not tell that there is a touch screen');
  const tag = page.locator('.bt-tag-label');
  // Waits until the view has moved into the room of the closed notes.
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeHidden();
  await tag.tap({ trial: true });
  const middle = await tag.locator('rect').evaluate((rect) => {
    const { x, y, width, height } = rect.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });
  // The label is 18 high.
  await page.touchscreen.tap(middle.x, middle.y + 11);
  await expect(page.getByRole('combobox', { name: 'Find ideas' })).toHaveValue('#food');
});
