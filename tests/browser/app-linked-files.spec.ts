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
const status = (page: Page) => page.locator('#status');
const state = (page: Page) => page.locator('#document-state');
const asked = (page: Page) => page.evaluate(() => window.asked);

test.beforeEach(async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can write into files.');
  await page.addInitScript(() => {
    window.answer = 'plan.braintornado';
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
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  await expect(state(page)).toBeHidden();
  expect(await contentOf(page, 'plan.braintornado')).toContain('"One"');

  await addIdea(page, 'Two');
  await expect(state(page)).toBeVisible();
  await button(page, 'Save').click();
  await expect(state(page)).toBeHidden();
  const text = await contentOf(page, 'plan.braintornado');
  expect(text).toContain('"Two"');
  // Complete, although the previous content was shorter.
  expect(JSON.parse(text)).toHaveProperty('schemaVersion', 1);
  expect(await asked(page)).toEqual(['Community garden.braintornado']);
  await button(page, 'Document details').click();
  await expect(page.locator('#details-list')).toContainText('plan.braintornado');
});

test('a shorter document leaves nothing of a longer one', async ({ page }) => {
  await write(page, 'plan.braintornado', 'x'.repeat(100_000));
  await button(page, 'New').click();
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  expect(JSON.parse(await contentOf(page, 'plan.braintornado'))).toHaveProperty('schemaVersion', 1);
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

  await answer(page, 'plan.braintornado');
  await button(page, 'New').click();
  await page.getByRole('dialog').getByText('Save', { exact: true }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  expect(await contentOf(page, 'plan.braintornado')).toContain('"Mine"');
});

test('saves into the opened file, and a new document gets a file of its own', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  await button(page, 'New').click();
  await answer(page, 'other.braintornado');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in other.braintornado.');

  await answer(page, 'plan.braintornado');
  await button(page, 'Open').click();
  await expect(node(page, 'Herbs')).toBeVisible();
  await addIdea(page, 'Later');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  expect(await contentOf(page, 'plan.braintornado')).toContain('"Later"');
  expect(await contentOf(page, 'other.braintornado')).not.toContain('"Later"');
  expect(await asked(page)).toEqual([
    'Community garden.braintornado',
    'New idea.braintornado',
    'open',
  ]);
});

test('saving never replaces an opened Markdown file', async ({ page }) => {
  await write(page, 'list.md', '# List\n\n- a\n');
  await answer(page, 'list.md');
  await button(page, 'Open').click();
  await expect(node(page, 'List')).toBeVisible();
  await answer(page, 'plan.braintornado');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  expect(await contentOf(page, 'list.md')).toBe('# List\n\n- a\n');
});

test('saves as another file, which then belongs to the document', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  await answer(page, 'copy.braintornado');
  await button(page, 'Save as').click();
  await expect(status(page)).toHaveText('Saved in copy.braintornado.');
  await addIdea(page, 'Only here');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in copy.braintornado.');
  expect(await contentOf(page, 'plan.braintornado')).not.toContain('"Only here"');

  // Canceling keeps the file of the document.
  await answer(page, 'AbortError');
  await page.keyboard.press('Control+Shift+S');
  await expect.poll(() => asked(page)).toHaveLength(3);
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in copy.braintornado.');
  expect(await asked(page)).toHaveLength(3);
});

test('does not replace what another program has written', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  await write(page, 'plan.braintornado', 'newer');
  await addIdea(page, 'Mine');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText(
    'plan.braintornado was not saved. Another program has changed it. Save again to choose a file.',
  );
  await expect(state(page)).toBeVisible();
  expect(await contentOf(page, 'plan.braintornado')).toBe('newer');
  // The user decides, in the dialog of the browser.
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  expect(await contentOf(page, 'plan.braintornado')).toContain('"Mine"');
});

test('says why a file could not be written, and stays unsaved', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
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
    await (await navigator.storage.getDirectory()).removeEntry('plan.braintornado');
  });
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('It is no longer there.');
  await expect(state(page)).toBeVisible();
});

test('edits made while a file is written stay unsaved, and saves never overlap', async ({
  page,
}) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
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
  await expect.poll(() => contentOf(page, 'plan.braintornado')).toContain('"First"');
  expect(await contentOf(page, 'plan.braintornado')).not.toContain('"Second"');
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
  expect(await contentOf(page, 'plan.braintornado')).toContain('"Third"');
  await expect(body).toHaveAttribute('data-most-at-once', '1');
});

/** Writing ends only when the test says so, however fast the machine is. */
async function holdWriting(page: Page): Promise<() => Promise<unknown>> {
  await page.evaluate(() => {
    const close = FileSystemWritableFileStream.prototype.close;
    FileSystemWritableFileStream.prototype.close = async function () {
      document.body.dataset['writing'] = '';
      await new Promise((resolve) => addEventListener('finish-writing', resolve, { once: true }));
      delete document.body.dataset['writing'];
      await close.call(this);
    };
  });
  return () => page.evaluate(() => dispatchEvent(new Event('finish-writing')));
}
const writing = (page: Page) => page.locator('body[data-writing]');
const answerQuestion = (page: Page, text: string) =>
  page.getByRole('dialog').getByText(text, { exact: true }).click();

test('asks again when the user goes on editing while the file is written', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  await addIdea(page, 'First');
  const finishWriting = await holdWriting(page);
  await button(page, 'New').click();
  await answerQuestion(page, 'Save');
  await expect(writing(page)).toBeAttached();
  await addIdea(page, 'Second');
  // Still being typed when the file is ready.
  await button(page, 'Add child').click();
  await page.keyboard.type('Third');
  await finishWriting();
  await expect(page.getByRole('dialog')).toBeVisible();

  await answerQuestion(page, 'Save');
  await expect(writing(page)).toBeAttached();
  await finishWriting();
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  const saved = await contentOf(page, 'plan.braintornado');
  expect(saved).toContain('"Second"');
  expect(saved).toContain('"Third"');
});

test('a save that waits does not go on with another document', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  const finishWriting = await holdWriting(page);
  await addIdea(page, 'First');
  await page.keyboard.press('Control+s');
  await expect(writing(page)).toBeAttached();
  await addIdea(page, 'Second');
  await page.keyboard.press('Control+s');
  await button(page, 'New').click();
  await answerQuestion(page, 'Discard changes');
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  await finishWriting();
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  // The new document has no file, and nobody has asked to save it.
  expect(await asked(page)).toHaveLength(1);
});

test.describe('files opened on the device', () => {
  /** Starts the application again, ready to get files whose content comes when the test says so. */
  async function startLaunchable(page: Page) {
    await page.addInitScript(() => {
      const setConsumer = (consumer: unknown) => Object.assign(window, { consumer });
      Object.defineProperty(window, 'launchQueue', { value: { setConsumer } });
    });
    await page.goto('/');
    await expect(page.getByRole('treeitem')).toHaveCount(1);
  }
  const launch = (page: Page, title: string) =>
    page.evaluate((name) => {
      const nodes = { r: { id: 'r', title: name, children: [] } };
      const data = { schemaVersion: 1, documentId: name, rootId: 'r', nodes };
      const fileName = `${name}.braintornado`;
      const getFile = async () => {
        await new Promise((resolve) => addEventListener(`read-${name}`, resolve, { once: true }));
        return new File([JSON.stringify(data)], fileName);
      };
      const { consumer } = window as unknown as { consumer: (launched: object) => void };
      consumer({ files: [{ kind: 'file', name: fileName, getFile }] });
    }, title);
  const finishReading = (page: Page, title: string) =>
    page.evaluate((name) => {
      dispatchEvent(new Event(`read-${name}`));
      // Gives an outdated file the time to do harm.
      return new Promise((resolve) => setTimeout(resolve, 50));
    }, title);

  test('the last one wins, whichever can be read first', async ({ page }) => {
    await startLaunchable(page);
    await launch(page, 'Early');
    await launch(page, 'Late');
    await finishReading(page, 'Late');
    await expect(node(page, 'Late')).toBeVisible();
    await finishReading(page, 'Early');
    await expect(node(page, 'Late')).toBeVisible();
  });

  test('the last one wins also while a question is open', async ({ page }) => {
    await startLaunchable(page);
    await addIdea(page, 'Mine');
    for (const title of ['Early', 'Late']) {
      await launch(page, title);
      await finishReading(page, title);
      await expect(page.getByRole('dialog')).toBeVisible();
    }
    await answerQuestion(page, 'Discard changes');
    await expect(node(page, 'Late')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

test('downloads when the browser forbids to choose a file', async ({ page }) => {
  await answer(page, 'SecurityError');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Control+s'),
  ]);
  expect(file.suggestedFilename()).toBe('Community garden.braintornado');
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Open').click();
  await chooser;
});

test('an older JSON file is saved in place', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  await write(page, 'old.json', await contentOf(page, 'plan.braintornado'));
  await answer(page, 'old.json');
  await button(page, 'Open').click();
  await expect(node(page, 'Herbs')).toBeVisible();
  await addIdea(page, 'Added');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in old.json.');
  expect(await contentOf(page, 'old.json')).toContain('"Added"');
});

test('a dropped file opens and is saved in place', async ({ page }) => {
  await write(
    page,
    'dropped.braintornado',
    '{"schemaVersion":1,"documentId":"d","rootId":"r","nodes":{"r":{"id":"r","title":"Dropped","children":[]}}}',
  );
  await page.evaluate(async () => {
    const folder = await navigator.storage.getDirectory();
    const handle = await folder.getFileHandle('dropped.braintornado');
    Object.assign(DataTransferItem.prototype, {
      getAsFileSystemHandle: () => Promise.resolve(handle),
    });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(await handle.getFile());
    dispatchEvent(new DragEvent('drop', { dataTransfer, cancelable: true }));
  });
  await expect(node(page, 'Dropped')).toBeVisible();
  await addIdea(page, 'Added');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in dropped.braintornado.');
  expect(await asked(page)).toEqual([]);
});

test('a file that the device opens with the application belongs to the document', async ({
  page,
}) => {
  await page.keyboard.press('Control+s');
  await expect(status(page)).toContainText('Saved in');
  await page.addInitScript(() => {
    const launchQueue = {
      setConsumer: (consumer: (launch: { files: FileSystemFileHandle[] }) => void) => {
        void navigator.storage
          .getDirectory()
          .then((folder) => folder.getFileHandle('plan.braintornado'))
          .then((handle) => consumer({ files: [handle] }));
      },
    };
    Object.defineProperty(window, 'launchQueue', { value: launchQueue });
  });
  await page.goto('/');
  await expect(node(page, 'Herbs')).toBeVisible();
  await addIdea(page, 'Launched');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved in plan.braintornado.');
  expect(await contentOf(page, 'plan.braintornado')).toContain('"Launched"');
  expect(await asked(page)).toEqual([]);
});

test.describe('auto-save', () => {
  const interval = (page: Page) => page.getByRole('combobox', { name: 'Save automatically' });
  const MINUTE = 60_000;

  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await expect(page.getByRole('treeitem')).toHaveCount(1);
  });

  async function switchOn(page: Page) {
    await page.keyboard.press('Alt+a');
    await expect(interval(page)).toBeFocused();
    await interval(page).selectOption('Every minute');
  }

  /** Tries again also when the file is just being replaced and cannot be read. */
  const expectContent = (page: Page, text: string) =>
    expect(async () => {
      expect(await contentOf(page, 'plan.braintornado')).toContain(text);
    }).toPass();

  test('starts after the first save and then needs nothing', async ({ page }) => {
    await switchOn(page);
    const menu = page.locator('#auto-save');
    await expect(menu).toContainText('Starts when you have saved this document once.');
    await page.keyboard.press('Escape');
    await addIdea(page, 'One');
    await expect(state(page)).toHaveText('Unsaved changes, save once');
    await page.clock.runFor(2 * MINUTE);
    // It never opens a dialog by itself.
    expect(await asked(page)).toEqual([]);
    await expect(state(page)).toBeVisible();

    await page.keyboard.press('Control+s');
    await expect(state(page)).toBeHidden();
    await addIdea(page, 'Two');
    await expect(state(page)).toHaveText('Unsaved changes');
    await page.clock.runFor(MINUTE);
    await expect(state(page)).toBeHidden();
    expect(await contentOf(page, 'plan.braintornado')).toContain('"Two"');
    await expect(status(page)).toBeEmpty();
    await button(page, 'Auto-save').click();
    await expect(menu).toContainText('Saves into plan.braintornado.');
    await expect(button(page, 'Auto-save')).toHaveAttribute('aria-pressed', 'true');
  });

  test('does not interrupt typing', async ({ page }) => {
    await switchOn(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+s');
    await expect(status(page)).toContainText('Saved in');
    await addIdea(page, 'Done');
    await button(page, 'Rename').click();
    const title = page.getByRole('textbox', { name: 'Title' });
    await title.fill('Half a ti');
    await page.clock.runFor(MINUTE);
    await expectContent(page, '"Done"');
    await expect(title).toBeFocused();
    await expect(title).toHaveValue('Half a ti');
    await page.keyboard.type('tle');
    await page.keyboard.press('Enter');
    await expect(node(page, 'Half a title')).toBeVisible();

    // Notes are often typed for a long time, so they are saved meanwhile.
    await page.keyboard.press('Shift+F2');
    const notes = page.getByRole('textbox', { name: 'Notes' });
    await page.keyboard.type('A long thought');
    await page.keyboard.press('ArrowLeft');
    await page.clock.runFor(MINUTE);
    await expectContent(page, '"notes": "A long thought"');
    await expect(notes).toBeFocused();
    await page.keyboard.type('!');
    await expect(notes).toHaveValue('A long though!t');
  });

  test('leaves a file alone that was only opened', async ({ page }) => {
    await addIdea(page, 'Saved');
    await page.keyboard.press('Control+s');
    await expect(status(page)).toContainText('Saved in');
    const saved = await contentOf(page, 'plan.braintornado');
    await button(page, 'Open').click();
    // Undo starts anew with the opened document.
    await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
    await switchOn(page);
    await page.keyboard.press('Escape');
    await addIdea(page, 'Only tried');
    await page.clock.runFor(2 * MINUTE);
    // The browser would ask for permission, out of the blue.
    await expect(state(page)).toHaveText('Unsaved changes, save once');
    expect(await contentOf(page, 'plan.braintornado')).toBe(saved);
  });

  test('stops at a file that another program has changed', async ({ page }) => {
    await switchOn(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+s');
    await expect(status(page)).toContainText('Saved in');
    await write(page, 'plan.braintornado', 'newer');
    await addIdea(page, 'Mine');
    await page.clock.runFor(MINUTE);
    await expect(status(page)).toContainText('Another program has changed it.');
    await expect(state(page)).toHaveText('Unsaved changes, save once');
    await page.clock.runFor(2 * MINUTE);
    expect(await contentOf(page, 'plan.braintornado')).toBe('newer');
  });

  test('is remembered, but a new document has to be saved once', async ({ page }) => {
    await switchOn(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+s');
    await expect(status(page)).toContainText('Saved in');
    const saved = await contentOf(page, 'plan.braintornado');
    await button(page, 'New').click();
    await addIdea(page, 'Other');
    await page.clock.runFor(2 * MINUTE);
    expect(await contentOf(page, 'plan.braintornado')).toBe(saved);
    await expect(state(page)).toHaveText('Unsaved changes, save once');

    page.on('dialog', (dialog) => void dialog.accept());
    await page.reload();
    await expect(button(page, 'Auto-save')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Discard', exact: true }).click();
    await button(page, 'Auto-save').click();
    await expect(interval(page)).toHaveValue('60');
    await interval(page).selectOption('Off');
    await expect(button(page, 'Auto-save')).toHaveAttribute('aria-pressed', 'false');
  });
});
