import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { withoutLinkedFiles } from './sample.ts';

const question = (page: Page) => page.getByRole('dialog', { name: /has unsaved changes from/ });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const state = (page: Page) => page.locator('#document-state');
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });
const entries = (page: Page) => page.evaluate(() => Object.keys(localStorage).length);

test.beforeEach(({ context }) => withoutLinkedFiles(context));

async function openApp(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto('/');
  await expect(node(page, 'New idea')).toBeVisible();
  return page;
}

async function addIdea(page: Page, title: string) {
  await button(page, 'Add child').click();
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
}

/** Ends a page with unsaved work, without the question that the browser would ask. */
async function leaveWork(context: BrowserContext, title: string) {
  const page = await openApp(context);
  await addIdea(page, title);
  await expect.poll(() => entries(page)).toBeGreaterThan(0);
  await page.close();
}

test('offers work that was left behind, which stays unsaved', async ({ context }) => {
  await leaveWork(context, 'Precious');
  let page = await openApp(context);
  await expect(question(page)).toContainText('“New idea”');
  await button(page, 'Restore').click();
  await expect(node(page, 'Precious')).toBeVisible();
  await expect(state(page)).toBeVisible();
  // Still protected without any further edit.
  await page.close();
  page = await openApp(context);
  await button(page, 'Restore').click();
  await expect(node(page, 'Precious')).toBeVisible();

  await Promise.all([page.waitForEvent('download'), button(page, 'Save').click()]);
  await expect(state(page)).toBeHidden();
  expect(await entries(page)).toBe(0);
});

test('discards only when told to', async ({ context }) => {
  await leaveWork(context, 'Unwanted');
  let page = await openApp(context);
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeHidden();
  await page.close();

  page = await openApp(context);
  await button(page, 'Discard').click();
  await expect.poll(() => entries(page)).toBe(0);
  await expect(node(page, 'Unwanted')).toHaveCount(0);
  await expect(page.getByRole('tree')).toBeFocused();
});

test('leaves the work of pages that are still open alone', async ({ context }) => {
  const first = await openApp(context);
  await addIdea(first, 'In progress');
  await expect.poll(() => entries(first)).toBe(1);
  const second = await openApp(context);
  await addIdea(second, 'Something else');
  await expect.poll(() => entries(second)).toBe(2);
  await expect(question(second)).toBeHidden();
  // Giving up work in one page keeps that of the other.
  await button(second, 'New').click();
  await button(second, 'Discard changes').click();
  await expect.poll(() => entries(second)).toBe(1);
});

test('survives reloading, and damaged entries do no harm', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('brain-tornado.unsaved.x', '{"storedAt":9e12,"text":"{}"}');
    localStorage.setItem('brain-tornado.unsaved.y', 'damaged');
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  await addIdea(page, 'Reloaded');
  // At once, before the delay has passed: leaving the page stores the latest state.
  await page.reload();
  await button(page, 'Restore').click();
  await expect(node(page, 'Reloaded')).toBeVisible();
});

const fillStorage = (target: Page | BrowserContext) =>
  target.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });

test('keeps the old entry when restored work cannot be stored again', async ({ context }) => {
  await leaveWork(context, 'Precious');
  await fillStorage(context);
  const page = await openApp(context);
  await button(page, 'Restore').click();
  await expect(node(page, 'Precious')).toBeVisible();
  await expect(page.getByRole('status')).toContainText('too large to be recovered');
  expect(await entries(page)).toBe(1);
});

test('says so once when there is not enough space', async ({ page }) => {
  await fillStorage(page);
  await page.goto('/');
  await addIdea(page, 'Large');
  await expect(page.getByRole('status')).toContainText('too large to be recovered');
  await expect(node(page, 'Large')).toBeVisible();
});

test('keeps the last copy when a newer one does not fit', async ({ context }) => {
  let page = await openApp(context);
  await addIdea(page, 'Stored');
  await expect.poll(() => entries(page)).toBe(1);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await addIdea(page, 'Too much');
  await expect(page.getByRole('status')).toContainText('latest changes cannot be recovered');
  await button(page, 'Document details').click();
  await expect(page.locator('#details-list')).toContainText('without the latest changes');
  await page.close();

  page = await openApp(context);
  await button(page, 'Restore').click();
  await expect(node(page, 'Stored')).toBeVisible();
  await expect(node(page, 'Too much')).toHaveCount(0);
});

test('includes notes that are still being typed', async ({ context }) => {
  let page = await openApp(context);
  const notes = () => page.getByRole('textbox', { name: 'Notes' });
  await page.keyboard.press('Shift+F2');
  await notes().fill('A long thought');
  await expect.poll(() => entries(page)).toBe(1);
  // Typing alone is not an edit yet, and Escape gives it up together with its copy.
  await expect(state(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect.poll(() => entries(page)).toBe(0);

  await notes().fill('A longer thought');
  await expect.poll(() => entries(page)).toBe(1);
  // Closing without the usual events, as in a crash.
  await page.close();
  page = await openApp(context);
  await button(page, 'Restore').click();
  await page.keyboard.press('Shift+F2');
  await expect(notes()).toHaveValue('A longer thought');
});

test('says when work cannot be protected here', async ({ page }) => {
  await page.addInitScript(() => delete (Navigator.prototype as { locks?: unknown }).locks);
  await page.goto('/');
  await button(page, 'Document details').click();
  await expect(page.locator('#details-list')).toContainText('Not possible');
});

/** Opens the application while the lock of a page that was just closed is still held. */
async function openBeforeRelease(context: BrowserContext) {
  await leaveWork(context, 'Precious');
  const holder = await context.newPage();
  await holder.goto('/licenses.md');
  await holder.evaluate(() => {
    const [key = ''] = Object.keys(localStorage);
    return new Promise<void>((isHeld) => {
      void navigator.locks.request(key, () => {
        isHeld();
        return new Promise<void>((release) => addEventListener('release', () => release()));
      });
    });
  });
  // The pauses of the application end only when the test says so, however fast the machine is.
  await context.addInitScript(() => {
    const start = window.setTimeout;
    window.setTimeout = ((callback: () => void, delay?: number) => {
      if (delay !== 1_000) return start(callback, delay);
      addEventListener('end-pauses', callback, { once: true });
      return 0;
    }) as typeof setTimeout;
  });
  const page = await openApp(context);
  const endPauses = () => page.evaluate(() => dispatchEvent(new Event('end-pauses')));
  const release = async () => {
    await holder.evaluate(() => dispatchEvent(new Event('release')));
    await endPauses();
  };
  return { page, release, endPauses };
}

test('offers work whose page is released late', async ({ context }) => {
  const { page, release } = await openBeforeRelease(context);
  await expect(question(page)).toBeHidden();
  await release();
  await button(page, 'Restore').click();
  await expect(node(page, 'Precious')).toBeVisible();
});

test('does not interrupt work that has begun meanwhile', async ({ context }) => {
  const { page, release, endPauses } = await openBeforeRelease(context);
  await page.keyboard.press('F2');
  await page.keyboard.type('Begun');
  await release();
  // Time in which the question would appear.
  await page.waitForTimeout(300);
  await expect(question(page)).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(node(page, 'Begun')).toBeVisible();
  await endPauses();
  // The own copy and the one that waits for the next start.
  await expect.poll(() => entries(page)).toBe(2);
});
