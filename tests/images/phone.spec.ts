import { expect, test } from '@playwright/test';
import { boxOf, IMAGES, node } from './helpers.ts';
import { startWithSample } from '../browser/sample.ts';

/** The pictures of a phone in docs/user-guide.md. */
test.use({ viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2027-01-15T10:30:00');
  await startWithSample(page);
});

test('phone', async ({ page }) => {
  await node(page, 'Herbs').tap();
  await expect(page.locator('#path')).toContainText('Herbs');
  await page.screenshot({ path: `${IMAGES}/phone.png` });
  await page.getByRole('button', { name: 'Menu' }).tap();
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
  await page.screenshot({ path: `${IMAGES}/phone-menu.png` });
});

test('dragging with a finger', async ({ page }) => {
  // Enlarged, as somebody would do it to read the titles.
  await node(page, 'Money').tap();
  await expect(page.locator('#path')).toContainText('Money');
  await page.evaluate(() =>
    document.querySelector<HTMLElement>('[data-action="zoom-in"]')?.click(),
  );
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove', x: number, y: number) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y }] });
  const from = await boxOf(page, 'Small yearly fee');
  const to = await boxOf(page, 'What to grow');
  await touch('touchStart', from.x + from.width / 2, from.y + from.height / 2);
  await expect(page.locator('.bt-dragged').first()).toBeVisible();
  await touch('touchMove', to.x + to.width / 2, to.y + to.height / 2);
  await expect(page.locator('.bt-drop > *')).not.toHaveCount(0);
  await page.screenshot({ path: `${IMAGES}/phone-drag.png` });
});
