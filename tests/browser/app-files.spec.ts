import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Locator, type Page } from '@playwright/test';
import type { DocumentData } from '../../src/core/index.ts';
import { startWithSample, withoutLinkedFiles } from './sample.ts';

type Box = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await withoutLinkedFiles(page);
  await startWithSample(page);
});

test.afterEach(() => expect(errors).toEqual([]));

const items = (page: Page) => page.getByRole('treeitem');
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const status = (page: Page) => page.locator('#status');
const state = (page: Page) => page.locator('#document-state');
const dialog = (page: Page) => page.getByRole('dialog');

async function choose(page: Page, name: string, content: string | Buffer) {
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Open').click();
  await (await chooser).setFiles({ name, mimeType: '', buffer: Buffer.from(content) });
}

async function download(page: Page, action: () => Promise<unknown>) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()]);
  // WebKit in Playwright replaces the spaces of file names.
  return { name: file.suggestedFilename().replaceAll('_', ' '), text: await textOf(file) };
}
const textOf = async (file: Download) => readFile(await file.path(), 'utf8');

const exportAs = (page: Page, name: string) =>
  download(page, async () => {
    await button(page, 'Export').click();
    await button(page, name).click();
  });

async function openSample(page: Page) {
  await button(page, 'Help').click();
  await button(page, 'Open the sample').click();
}

async function addIdea(page: Page, title: string) {
  await button(page, 'Add child').click();
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
}

const FILE = JSON.stringify({
  schemaVersion: 1,
  documentId: 'd',
  rootId: 'r',
  nodes: {
    r: { id: 'r', title: 'Plan: A/B?', children: ['x'], metadata: { color: 'red' } },
    x: { id: 'x', title: 'One', notes: 'Text', children: [] },
  },
});

test('saves a file that opens again unchanged', async ({ page }) => {
  await choose(page, 'plan.json', FILE);
  await expect(items(page)).toHaveCount(2);
  await addIdea(page, 'Two');
  await expect(state(page)).toBeVisible();
  await expect(page).toHaveTitle('• Plan: A/B? – BrainTornado');

  const saved = await download(page, () => button(page, 'Save').click());
  expect(saved.name).toBe('Plan A B.braintornado');
  await expect(state(page)).toBeHidden();
  await expect(page).toHaveTitle('Plan: A/B? – BrainTornado');
  const { nodes, ...rest } = JSON.parse(saved.text) as DocumentData;
  expect(rest).toEqual({ schemaVersion: 1, documentId: 'd', rootId: 'r' });
  expect(Object.values(nodes).map(({ title }) => title)).toEqual(['Plan: A/B?', 'One', 'Two']);
  expect(nodes['r']?.metadata).toEqual({ color: 'red' });
  expect(nodes['x']).toMatchObject({ id: 'x', notes: 'Text' });

  // Nothing is unsaved, so there is no question.
  await button(page, 'New').click();
  await expect(items(page)).toHaveCount(1);
  await choose(page, saved.name, saved.text);
  await expect(items(page)).toHaveCount(3);
  const again = await download(page, () => page.keyboard.press('Control+s'));
  expect(again.text).toBe(saved.text);
});

test('undoing back to the saved content counts as saved', async ({ page }) => {
  await addIdea(page, 'Two');
  await download(page, () => page.keyboard.press('Control+s'));
  await button(page, 'Undo').click();
  await expect(state(page)).toBeVisible();
  await button(page, 'Redo').click();
  await expect(state(page)).toBeHidden();
});

test('saving includes the text that is being typed', async ({ page }) => {
  await button(page, 'Rename').click();
  await page.keyboard.type('Typed title');
  const first = await download(page, () => page.keyboard.press('Control+s'));
  expect(first.name).toBe('Typed title.braintornado');
  const notes = page.getByRole('textbox', { name: 'Notes' });
  await page.keyboard.press('Shift+F2');
  await notes.fill('Typed notes');
  const second = await download(page, () => page.keyboard.press('Control+s'));
  expect(second.text).toContain('"Typed notes"');
  await expect(notes).toBeFocused();
});

test('does not save while a typed title is refused', async ({ page }) => {
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  await button(page, 'Rename').click();
  await page.getByRole('textbox', { name: 'Title' }).fill('x'.repeat(10_001));
  await button(page, 'Save').click();
  await expect(status(page)).toContainText('longer than');
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeVisible();
  expect(downloads).toBe(0);
});

test.describe('unsaved changes', () => {
  const actions: [string, (page: Page) => Promise<unknown>, number][] = [
    ['New', (page) => button(page, 'New').click(), 1],
    ['Sample', openSample, 23],
    ['Open', (page) => choose(page, 'plan.json', FILE), 2],
  ];
  for (const [name, replace, count] of actions) {
    test(`${name} asks to save, discard or cancel`, async ({ page }) => {
      await addIdea(page, 'Mine');
      await replace(page);
      await expect(dialog(page)).toBeVisible();
      await button(page, 'Cancel').click();
      await expect(node(page, 'Mine')).toBeVisible();
      await replace(page);
      // Opening a file takes a moment before the question appears.
      await expect(dialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toBeHidden();
      await expect(node(page, 'Mine')).toBeVisible();
      await expect(state(page)).toBeVisible();

      await replace(page);
      const saved = await download(page, () =>
        dialog(page).getByText('Save', { exact: true }).click(),
      );
      expect(saved.text).toContain('"Mine"');
      await expect(items(page)).toHaveCount(count);
      await expect(state(page)).toBeHidden();

      await addIdea(page, 'Other');
      await replace(page);
      await button(page, 'Discard changes').click();
      await expect(node(page, 'Other')).toHaveCount(0);
      await expect(items(page)).toHaveCount(count);

      // Escape must not repeat the answer given before.
      await addIdea(page, 'Last');
      await replace(page);
      await expect(dialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toBeHidden();
      await expect(node(page, 'Last')).toBeVisible();
      await expect(state(page)).toBeVisible();
    });
  }

  test('closing the page asks, but only when something would be lost', async ({ page }) => {
    const questions: string[] = [];
    page.on('dialog', (question) => {
      questions.push(question.type());
      void question.accept();
    });
    await button(page, 'Fit').click();
    await page.reload();
    expect(questions).toEqual([]);
    await button(page, 'Rename').click();
    await page.keyboard.type('Not committed yet');
    await page.reload();
    expect(questions).toEqual(['beforeunload']);
  });
});

test.describe('files that cannot be opened', () => {
  const cases: [string, string, string | Buffer, RegExp][] = [
    ['damaged content', 'a.braintornado', '{', /not valid JSON/],
    ['damaged JSON', 'a.json', '{"schemaVersion": 1', /not valid JSON/],
    ['another format version', 'a.json', FILE.replace(':1', ':7'), /version 7 is not supported/],
    ['a broken tree', 'a.json', FILE.replace('["x"]', '["x","y"]'), /child does not exist/],
    ['a wrong file type', 'a.png', 'x', /Choose a file of type \.braintornado,\.json,\.md/],
    ['a type that JavaScript objects know', 'a.constructor', 'x', /Choose a file of type/],
    ['a file without a type', 'a', 'x', /Choose a file of type/],
    ['a binary file', 'a.md', Buffer.from([0xff, 0xfe, 0x00]), /not UTF-8/],
    ['nested too deeply', 'a.md', '>'.repeat(100_000), /nested too deeply/],
  ];
  for (const [name, file, content, message] of cases) {
    test(`${name}: explains why and keeps the document`, async ({ page }) => {
      await addIdea(page, 'Mine');
      await choose(page, file, content);
      await expect(status(page)).toContainText(message);
      await expect(dialog(page)).toBeHidden();
      await expect(node(page, 'Mine')).toBeVisible();
      await button(page, 'Undo').click();
      await expect(node(page, 'Mine')).toHaveCount(0);
    });
  }
});

test('of two overlapping opens, the last one wins', async ({ page }) => {
  // Reading the first file ends only when the test says so, however fast the machine is.
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      const content = await read.call(this);
      if (this.size > 1000) {
        await new Promise((resolve) => addEventListener('finish-reading', resolve, { once: true }));
        // After the application has handled the content, which it gets first.
        setTimeout(() => (document.body.dataset['slowFile'] = 'handled'));
      }
      return content;
    };
  });
  await choose(page, 'slow.md', `# Slow\n${'- a\n'.repeat(500)}`);
  await choose(page, 'fast.md', '# Fast\n- b');
  await expect(node(page, 'Fast')).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event('finish-reading')));
  await expect(page.locator('body')).toHaveAttribute('data-slow-file', 'handled');
  await expect(node(page, 'Fast')).toBeVisible();
  await expect(items(page)).toHaveCount(2);
});

test('imports and exports Markdown, and tells what changes', async ({ page }) => {
  await choose(page, 'My list.md', '- *a*\n  - b\n\n  text\n');
  await expect(node(page, 'My list')).toBeVisible();
  await expect(node(page, 'b')).toHaveAttribute('aria-level', '3');
  await expect(status(page)).toContainText('Line 1: Titles and labels are plain text.');
  const exported = await exportAs(page, 'Markdown');
  expect(exported).toEqual({ name: 'My list.md', text: '# My list\n\n- a\n  > text\n  - b\n' });
  await expect(status(page)).toBeEmpty();

  await choose(page, 'plan.json', FILE);
  await exportAs(page, 'Markdown');
  await expect(status(page)).toContainText('cannot hold the additional data of 1 ideas');
});

test('exports SVG with or without collapsed branches', async ({ page }) => {
  await node(page, 'Money').locator('.bt-toggle').click();
  const shown = await exportAs(page, 'SVG as shown');
  expect(shown.name).toBe('Community garden.svg');
  expect(shown.text).not.toContain('Apply for a grant');
  await expect(status(page)).toContainText('3 ideas in collapsed branches');
  const all = await exportAs(page, 'SVG with collapsed branches');
  expect(all.text).toContain('Apply for a grant');
  await expect(state(page)).toBeHidden();
});

test('hostile files run nothing and load nothing', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('dialog', (question) => {
    errors.push(`dialog: ${question.message()}`);
    void question.dismiss();
  });
  const payloads = [
    '<script>alert(1)</script>',
    '<img src="http://evil.test/x.png" onerror="alert(1)">',
    '</title></text></svg><svg onload="alert(1)">',
    '![x](http://evil.test/y.png)',
    '[x](javascript:alert(1))',
  ];
  await choose(
    page,
    'a.md',
    `# Hostile\n${payloads.map((text) => `- x ${text}\n\n  ${text}\n`).join('')}`,
  );
  await expect(items(page)).toHaveCount(6);
  await node(page, `x ${payloads[0]}`).click();
  await page.keyboard.press('Shift+F2');
  await expect(page.getByRole('textbox', { name: 'Notes' })).toHaveValue(payloads[0] as string);

  const nodes = Object.fromEntries(
    payloads.map((title, i) => [`"><${i}`, { id: `"><${i}`, title, notes: title, children: [] }]),
  );
  const root = { id: 'r', title: payloads[1], children: Object.keys(nodes) };
  const file = { schemaVersion: 1, documentId: 'd', rootId: 'r', nodes: { r: root, ...nodes } };
  await choose(page, 'a.json', JSON.stringify(file));
  await expect(items(page)).toHaveCount(6);
  await expect(page.locator('main').locator('script, img, a, foreignObject')).toHaveCount(0);

  // The exported file, opened as a page of its own.
  const { text } = await exportAs(page, 'SVG as shown');
  await page.goto(`data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`);
  await expect(page.locator('g > g')).toHaveCount(6);
  await expect(page.locator('script, image, a, foreignObject, [onload], [onerror]')).toHaveCount(0);
  const foreign = requests.filter(
    (url) => !url.startsWith(`${baseURL}/`) && !/^(data|blob):/.test(url),
  );
  expect(foreign).toEqual([]);
});

test('nothing moves when a message or the unsaved state appears', async ({ page }) => {
  // The center, because the frame of a selected idea is thicker.
  const position = async () => {
    const { x, y, width, height } = (await node(page, 'Money').boundingBox()) as Box;
    return { x: x + width / 2, y: y + height / 2 };
  };
  const { x: withoutNotes } = await position();
  await page.keyboard.press('Shift+F2');
  // The next frame moves the diagram once, to the center of the smaller place beside the notes.
  await expect.poll(async () => (await position()).x).not.toBe(withoutNotes);
  const before = await position();
  const expectUnmoved = async () => {
    const { x, y } = await position();
    expect(Math.hypot(x - before.x, y - before.y)).toBeLessThan(0.5);
  };
  await choose(page, 'a.json', '{');
  await expect(status(page)).toBeVisible();
  await expectUnmoved();
  await button(page, 'Dismiss message').click();
  await expect(status(page)).toBeEmpty();
  await expect(button(page, 'Dismiss message')).toBeHidden();
  await choose(page, 'a.json', '{');
  await page.getByRole('textbox', { name: 'Notes' }).fill('Text');
  await node(page, 'Money').click();
  await expect(state(page)).toBeVisible();
  await expect(status(page)).toBeEmpty();
  await expectUnmoved();
  await expect(node(page, 'Money')).toHaveAttribute('aria-selected', 'true');
});

test.describe('dropped files', () => {
  /** Sends the event that the browser makes when files are dragged from another program. */
  const drag = (page: Page, type: string, files: Record<string, string>) =>
    page.evaluate(
      ([event, contents]) => {
        const dataTransfer = new DataTransfer();
        for (const [name, content] of Object.entries(contents)) {
          dataTransfer.items.add(new File([content], name));
        }
        const target = document.querySelector('#workspace svg');
        const init = { dataTransfer, bubbles: true, cancelable: true };
        // False when the page handles it, so that the browser does not show the file instead.
        return target?.dispatchEvent(new DragEvent(event, init));
      },
      [type, files] as const,
    );
  const hint = (page: Page) => page.getByText('Drop the file to open it');

  test('open, after the question about unsaved changes', async ({ page }) => {
    await expect(hint(page)).toBeHidden();
    expect(await drag(page, 'dragover', { 'plan.json': FILE })).toBe(false);
    await expect(hint(page)).toBeVisible();
    await drag(page, 'dragleave', { 'plan.json': FILE });
    await expect(hint(page)).toBeHidden();

    await addIdea(page, 'Mine');
    await drag(page, 'dragover', { 'plan.json': FILE });
    expect(await drag(page, 'drop', { 'plan.json': FILE })).toBe(false);
    await expect(hint(page)).toBeHidden();
    await expect(dialog(page)).toBeVisible();
    // The question comes first; another file cannot be dropped meanwhile.
    expect(await drag(page, 'drop', { 'list.md': '# List' })).toBe(false);
    await button(page, 'Discard changes').click();
    await expect(node(page, 'One')).toBeVisible();
    await drag(page, 'drop', { 'list.md': '# List\n- a' });
    await expect(node(page, 'List')).toBeVisible();
  });

  test('are refused when they cannot be opened', async ({ page }) => {
    await drag(page, 'drop', { 'a.md': '# A', 'b.md': '# B' });
    await expect(status(page)).toHaveText('Drop one file at a time.');
    await drag(page, 'drop', { 'a.png': 'x' });
    await expect(status(page)).toContainText('Choose a file of type');
    await expect(items(page)).toHaveCount(23);
    // Text is not for the page; text fields take it by themselves.
    expect(await drag(page, 'dragover', {})).toBe(true);
    await expect(hint(page)).toBeHidden();
  });
});

test('auto-save is not offered where files can only be downloaded', async ({ page }) => {
  await button(page, 'Auto-save').click();
  await expect(page.getByRole('combobox', { name: 'Save automatically' })).toBeDisabled();
  await expect(page.locator('#auto-save')).toContainText('this browser cannot write into files');
});
