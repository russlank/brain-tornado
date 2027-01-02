import { expect, type Page } from '@playwright/test';

export const IMAGES = 'docs/images';

export const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

export async function boxOf(page: Page, title: string) {
  // The editor draws in the next frame, so a key that was just pressed may not show yet.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const box = await node(page, title).locator('.bt-box').boundingBox();
  if (!box) throw new Error(`${title} is not visible.`);
  return box;
}

/** Starts a drag and leaves the pointer at a part of another idea. */
export async function dragTo(
  page: Page,
  from: string,
  to: string,
  share: { x: number; y: number },
) {
  const start = await boxOf(page, from);
  const end = await boxOf(page, to);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width * share.x, end.y + end.height * share.y, { steps: 5 });
  await expect(page.locator('.bt-drop > *')).not.toHaveCount(0);
}
