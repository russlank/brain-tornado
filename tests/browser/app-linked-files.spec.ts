import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

/**
 * Real files in the private storage of the browser stand in for those of the user. Only the dialogs
 * of the browser, which a test cannot operate, are replaced: `window.answer` is what they return.
 */
declare global {
  interface Window {
    answer: string;
    asked: string[];
  }
}

const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const status = (page: Page) => page.getByRole('status');
const state = (page: Page) => page.locator('#document-state');
const asked = (page: Page) => page.evaluate(() => window.asked);

test.beforeEach(async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can write into files.');
  await page.addInitScript(() => {
    window.answer = 'plan.json';
    window.asked = [];
    const pick = async (question: string) => {
      window.asked.push(question);
      if (/Error$/.test(window.answer)) throw new DOMException('Test', window.answer);
      const folder = await navigator.storage.getDirectory();
      return folder.getFileHandle(window.answer, { create: true });
    };
    Object.assign(window, {
      showSaveFilePicker: ({ suggestedName }: { suggestedName: string }) => pick(suggestedName),
      showOpenFilePicker: async () => [await pick('open')],
    });
  });
  await startWithSample(page);
});

const answer = (page: Page, value: string) =>
  page.evaluate((name) => (window.answer = name), value);

const contentOf = (page: Page, name: string) =>
  page.evaluate(async (file) => {
    const folder = await navigator.storage.getDirectory();
    return (await (await folder.getFileHandle(file)).getFile()).text();
  }, name);

const write = (page: Page, name: string, content: string) =>
  page.evaluate(
    async ([file, text]) => {
      const folder = await navigator.storage.getDirectory();
      const writable = await (await folder.getFileHandle(file, { create: true })).createWritable();
      await writable.write(text);
      await writable.close();
    },
    [name, content] as const,
  );

async function addIdea(page: Page, title: string) {
  await button(page, 'Add child').click();
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
}

test('asks for a file once and then writes into it', async ({ page }) => {
  await addIdea(page, 'One');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  await expect(state(page)).toBeHidden();
  expect(await contentOf(page, 'plan.json')).toContain('"One"');

  await addIdea(page, 'Two');
  await expect(state(page)).toBeVisible();
  await button(page, 'Save').click();
  await expect(state(page)).toBeHidden();
  const text = await contentOf(page, 'plan.json');
  expect(text).toContain('"Two"');
  // Complete, although the previous content was shorter.
  expect(JSON.parse(text)).toHaveProperty('schemaVersion', 1);
  expect(await asked(page)).toEqual(['Community garden.json']);
  await button(page, 'Document details').click();
  await expect(page.locator('#details-list')).toContainText('plan.json');
});

test('a shorter document leaves nothing of a longer one', async ({ page }) => {
  await write(page, 'plan.json', 'x'.repeat(100_000));
  await button(page, 'New').click();
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  expect(JSON.parse(await contentOf(page, 'plan.json'))).toHaveProperty('schemaVersion', 1);
});

test('canceling keeps the changes unsaved and the document open', async ({ page }) => {
  await addIdea(page, 'Mine');
  await answer(page, 'AbortError');
  await page.keyboard.press('Control+s');
  await expect.poll(() => asked(page)).toHaveLength(1);
  await expect(state(page)).toBeVisible();

  // The most dangerous place: another document is about to replace this one.
  await button(page, 'New').click();
  await page.getByRole('dialog').getByText('Save', { exact: true }).click();
  await expect.poll(() => asked(page)).toHaveLength(2);
  await expect(node(page, 'Mine')).toBeVisible();
  await expect(state(page)).toBeVisible();

  await answer(page, 'plan.json');
  await button(page, 'New').click();
  await page.getByRole('dialog').getByText('Save', { exact: true }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  expect(await contentOf(page, 'plan.json')).toContain('"Mine"');
});

test('saves into the opened file, and a new document gets a file of its own', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  await button(page, 'New').click();
  await answer(page, 'other.json');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in other.json.');

  await answer(page, 'plan.json');
  await button(page, 'Open').click();
  await expect(node(page, 'Herbs')).toBeVisible();
  await addIdea(page, 'Later');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  expect(await contentOf(page, 'plan.json')).toContain('"Later"');
  expect(await contentOf(page, 'other.json')).not.toContain('"Later"');
  expect(await asked(page)).toEqual(['Community garden.json', 'New idea.json', 'open']);
});

test('saving never replaces an opened Markdown file', async ({ page }) => {
  await write(page, 'list.md', '# List\n\n- a\n');
  await answer(page, 'list.md');
  await button(page, 'Open').click();
  await expect(node(page, 'List')).toBeVisible();
  await answer(page, 'plan.json');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  expect(await contentOf(page, 'list.md')).toBe('# List\n\n- a\n');
});

test('saves as another file, which then belongs to the document', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  await answer(page, 'copy.json');
  await button(page, 'Export').click();
  await button(page, 'Another JSON file').click();
  await expect(status(page)).toHaveText('Saved in copy.json.');
  await expect(button(page, 'Another JSON file')).toBeHidden();
  await addIdea(page, 'Only here');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in copy.json.');
  expect(await contentOf(page, 'plan.json')).not.toContain('"Only here"');

  // Canceling keeps the file of the document.
  await answer(page, 'AbortError');
  await page.keyboard.press('Control+Shift+S');
  await expect.poll(() => asked(page)).toHaveLength(3);
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in copy.json.');
  expect(await asked(page)).toHaveLength(3);
});

test('does not replace what another program has written', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  await write(page, 'plan.json', 'newer');
  await addIdea(page, 'Mine');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText(
    'plan.json was not saved. Another program has changed it. Save again to choose a file.',
  );
  await expect(state(page)).toBeVisible();
  expect(await contentOf(page, 'plan.json')).toBe('newer');
  // The user decides, in the dialog of the browser.
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  expect(await contentOf(page, 'plan.json')).toContain('"Mine"');
});

test('says why a file could not be written, and stays unsaved', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  await addIdea(page, 'Mine');
  await page.evaluate(() => {
    const original = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = () => {
      FileSystemFileHandle.prototype.createWritable = original;
      return Promise.reject(new DOMException('Test', 'NotAllowedError'));
    };
  });
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('The browser has no permission to change it.');
  await expect(state(page)).toBeVisible();

  await page.keyboard.press('Control+s');
  await expect(state(page)).toBeHidden();
  await addIdea(page, 'More');
  await page.evaluate(async () => {
    await (await navigator.storage.getDirectory()).removeEntry('plan.json');
  });
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('It is no longer there.');
  await expect(state(page)).toBeVisible();
});

test('edits made while a file is written stay unsaved, and saves never overlap', async ({
  page,
}) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.json.');
  // Writing ends only when the test says so, however fast the machine is.
  await page.evaluate(() => {
    const { dataset } = document.body;
    const close = FileSystemWritableFileStream.prototype.close;
    let open = 0;
    FileSystemWritableFileStream.prototype.close = async function () {
      open += 1;
      dataset['mostAtOnce'] = String(Math.max(open, Number(dataset['mostAtOnce'] ?? 0)));
      await new Promise((resolve) => addEventListener('finish-writing', resolve, { once: true }));
      await close.call(this);
      open -= 1;
    };
  });
  const body = page.locator('body');
  const finishWriting = () => page.evaluate(() => dispatchEvent(new Event('finish-writing')));
  await addIdea(page, 'First');
  await page.keyboard.press('Control+s');
  await expect(body).toHaveAttribute('data-most-at-once', '1');
  await addIdea(page, 'Second');
  await finishWriting();
  await expect.poll(() => contentOf(page, 'plan.json')).toContain('"First"');
  expect(await contentOf(page, 'plan.json')).not.toContain('"Second"');
  await expect(state(page)).toBeVisible();

  await page.keyboard.press('Control+s');
  await addIdea(page, 'Third');
  await page.keyboard.press('Control+s');
  await expect
    .poll(async () => {
      await finishWriting();
      return state(page).isHidden();
    })
    .toBe(true);
  expect(await contentOf(page, 'plan.json')).toContain('"Third"');
  await expect(body).toHaveAttribute('data-most-at-once', '1');
});

test('downloads when the browser forbids to choose a file', async ({ page }) => {
  await answer(page, 'SecurityError');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Control+s'),
  ]);
  expect(file.suggestedFilename()).toBe('Community garden.json');
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Open').click();
  await chooser;
});
