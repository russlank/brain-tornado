import { expect, type BrowserContext, type Page } from '@playwright/test';

/** Opens the application and in it the sample, as a user does with the keyboard. */
export async function startWithSample(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  await page.keyboard.press('F1');
  await page.getByRole('button', { name: 'Open the sample' }).press('Enter');
  await expect(page.getByRole('treeitem', { name: 'Herbs', exact: true })).toBeVisible();
  // The next frame fits it into the view, which would move everything during the test.
  await expect(page.locator('#zoom')).toHaveText(/^\d\d %$/);
}

/** Makes Chromium save and open files like the browsers that cannot write into them. */
export function withoutLinkedFiles(target: Page | BrowserContext) {
  return target.addInitScript(() => {
    Object.assign(window, { showSaveFilePicker: undefined, showOpenFilePicker: undefined });
  });
}
