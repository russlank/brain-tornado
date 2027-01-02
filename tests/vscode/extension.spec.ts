import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { test, type VsCode } from './vscode.ts';

const FILE = 'launch.braintornado';
const SAMPLE = readFileSync('examples/documents/product-launch.braintornado', 'utf8');

test.use({ files: { [FILE]: SAMPLE, 'new.braintornado': '', 'broken.braintornado': '{ "a": 1' } });

const idea = (vscode: VsCode, name: string) =>
  vscode.diagram().getByRole('treeitem', { name, exact: true });
/** VS Code shows a dot in the tab as long as something is not saved. */
const unsaved = ({ page }: VsCode) => page.locator('.tab.dirty');

test('edits, saves and takes back', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  await idea(vscode, 'Small product teams').click();
  await expect(unsaved(vscode)).toHaveCount(0);
  await keyboard.press('Tab');
  await keyboard.type('Startups');
  await keyboard.press('Enter');
  await expect(unsaved(vscode)).toHaveCount(1);
  await keyboard.press('Enter');
  await keyboard.type('Agencies');
  // Saving includes the title that is being typed.
  await keyboard.press('Control+s');
  await expect.poll(() => vscode.read(FILE)).toContain('"Agencies"');
  await expect(unsaved(vscode)).toHaveCount(0);

  // Each idea is one step, and undo leads back to the saved state and beyond.
  await keyboard.press('Control+z');
  await expect(idea(vscode, 'Agencies')).toHaveCount(0);
  await expect(idea(vscode, 'Startups')).toBeVisible();
  await expect(unsaved(vscode)).toHaveCount(1);
  await keyboard.press('Control+z');
  await expect(idea(vscode, 'Startups')).toHaveCount(0);
  await keyboard.press('Control+Shift+z');
  await expect(idea(vscode, 'Startups')).toBeVisible();
  await keyboard.press('Control+z');
  await expect(idea(vscode, 'Startups')).toHaveCount(0);
  await keyboard.press('Control+s');
  await expect.poll(() => vscode.read(FILE)).toBe(SAMPLE);
});

test('a new idea that gets no title leaves no trace', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await keyboard.press('Tab');
  await expect(vscode.diagram().getByRole('textbox', { name: 'Title' })).toBeFocused();
  await keyboard.press('Escape');
  await keyboard.press('F2');
  await keyboard.type('Aims');
  // While typing, undo is about the letters.
  await keyboard.press('Control+z');
  await expect(vscode.diagram().getByRole('textbox', { name: 'Title' })).toBeVisible();
  await keyboard.press('Escape');
  await expect(idea(vscode, 'Goals')).toBeVisible();
  await expect(unsaved(vscode)).toHaveCount(0);
});

test('notes become a part of the file', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await keyboard.press('Shift+F2');
  await expect(vscode.diagram().getByRole('textbox', { name: 'Notes' })).toBeFocused();
  await keyboard.type('Three are enough.');
  await keyboard.press('Control+s');
  await expect.poll(() => vscode.read(FILE)).toContain('Three are enough.');
  await keyboard.type(' Or two.');
  // After a pause, without leaving the field.
  await expect(unsaved(vscode)).toHaveCount(1);
  await expect(vscode.diagram().getByRole('textbox', { name: 'Notes' })).toBeFocused();
});

test('finds ideas, also in collapsed branches', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  const diagram = vscode.diagram();
  await vscode.open(FILE);
  await idea(vscode, 'Audience').click();
  await keyboard.press('Space');
  await expect(idea(vscode, 'Small product teams')).toHaveCount(0);
  await keyboard.press('Control+f');
  const field = diagram.getByRole('combobox', { name: 'Find ideas' });
  await expect(field).toBeFocused();
  await keyboard.type('teams');
  // Undo is about the letters here, and not about the document.
  await keyboard.press('Control+z');
  await expect(unsaved(vscode)).toHaveCount(0);
  await field.fill('product teams');
  await keyboard.press('Enter');
  await expect(idea(vscode, 'Small product teams')).toHaveAttribute('aria-selected', 'true');
  await expect(diagram.locator('#find-result')).toHaveText('1 of 1');
  await expect(diagram.locator('#path')).toHaveText(
    'Product launch › Audience › Small product teams',
  );
  await keyboard.press('Escape');
  await expect(field).toBeHidden();
  await keyboard.press('Home');
  await expect(diagram.locator('#path')).toHaveText('Product launch');
  // VS Code would open a field of its own.
  await keyboard.press('F3');
  await expect(idea(vscode, 'Small product teams')).toHaveAttribute('aria-selected', 'true');
  await expect(unsaved(vscode)).toHaveCount(0);
});

test('shows only what is found', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  const diagram = vscode.diagram();
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await keyboard.press('Shift+F2');
  await keyboard.type('#first');
  await keyboard.press('Control+s');
  await diagram.locator('.bt-tag-label').click();
  await expect(diagram.locator('#find-result')).toContainText('1 found, 2 of');
  await expect(idea(vscode, 'Audience')).toHaveCount(0);
  // VS Code would select something in a text editor.
  await keyboard.press('Control+Shift+l');
  await expect(idea(vscode, 'Audience')).toBeVisible();
  await expect(diagram.getByRole('combobox', { name: 'Find ideas' })).toBeFocused();
  await expect(unsaved(vscode)).toHaveCount(0);
});

test('shows all keys, and leaves F1 to VS Code', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await keyboard.press('?');
  const help = vscode.diagram().getByRole('dialog', { name: 'Keys and gestures' });
  await expect(help).toContainText('Ctrl+F');
  await expect(help).toContainText('Undo');
  await keyboard.press('Escape');
  await expect(help).toBeHidden();
  await keyboard.press('F1');
  await expect(vscode.page.locator('.quick-input-widget input').first()).toBeFocused();
});

test('exports beside the diagram', async ({ vscode }) => {
  const { page } = vscode;
  const exportAs = async (name: string, file: string) => {
    await idea(vscode, 'Goals').click();
    await page.keyboard.press('Control+e');
    await vscode.diagram().getByRole('button', { name, exact: true }).click();
    const field = page.locator('.quick-input-widget input').first();
    await expect(field).toHaveValue(join(vscode.folder, file));
    await page.keyboard.press('Enter');
    await expect.poll(() => vscode.read(file).catch(() => '')).toContain('Small product teams');
  };
  await vscode.open(FILE);
  await exportAs('Markdown', 'launch.md');
  expect(await vscode.read('launch.md')).toMatch(/^# Product launch\n/);
  await exportAs('SVG as shown', 'launch.svg');
  expect(await vscode.read('launch.svg')).toContain('<svg');
  await expect(unsaved(vscode)).toHaveCount(0);
});

test('hides the map in all diagrams', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  const button = vscode.diagram().getByRole('button', { name: 'Map' });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await idea(vscode, 'Goals').click();
  await keyboard.press('Alt+m');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await vscode.run('View: Close Editor');
  await vscode.open('new.braintornado');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

test('copies and pastes once', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  await idea(vscode, 'Small product teams').click();
  await keyboard.press('Control+c');
  await idea(vscode, 'Goals').click();
  await keyboard.press('Control+v');
  await expect(idea(vscode, 'Small product teams')).toHaveCount(2);
  await keyboard.press('Control+s');
  await expect
    .poll(async () => (await vscode.read(FILE)).split('Small product teams').length)
    .toBe(3);
});

test('follows the file when it changes elsewhere', async ({ vscode }) => {
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await vscode.write(FILE, SAMPLE.replace('"Small product teams"', '"Large teams"'));
  await expect(idea(vscode, 'Large teams')).toBeVisible();
  await expect(idea(vscode, 'Goals')).toHaveAttribute('aria-selected', 'true');
  await expect(unsaved(vscode)).toHaveCount(0);
  await vscode.write(FILE, '{');
  await expect(vscode.diagram().getByRole('alert')).toContainText('not valid JSON');
  // What was there before must not be exported.
  await vscode.page.keyboard.press('Control+e');
  await expect(vscode.diagram().locator('#export-menu')).toBeHidden();
  await vscode.write(FILE, SAMPLE);
  await expect(vscode.diagram().getByRole('alert')).toBeHidden();
  await expect(idea(vscode, 'Small product teams')).toBeVisible();
});

test('two diagrams of one file show the same', async ({ vscode }) => {
  const { page } = vscode;
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await vscode.run('View: Split Editor Right');
  await expect(page.locator('iframe.webview')).toHaveCount(2);
  const goals = vscode.diagram(1).getByRole('treeitem', { name: 'Goals', exact: true });
  await goals.click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Third');
  await page.keyboard.press('Enter');
  for (const index of [0, 1]) {
    const third = vscode.diagram(index).getByRole('treeitem', { name: 'Third', exact: true });
    await expect(third).toBeVisible();
  }
});

test('an empty file becomes a document with its name', async ({ vscode }) => {
  await vscode.open('new.braintornado');
  await expect(idea(vscode, 'new')).toBeVisible();
  await expect(unsaved(vscode)).toHaveCount(0);
  await idea(vscode, 'new').click();
  await vscode.page.keyboard.press('Tab');
  await vscode.page.keyboard.type('First');
  await vscode.page.keyboard.press('Enter');
  await vscode.page.keyboard.press('Control+s');
  await expect.poll(() => vscode.read('new.braintornado')).toContain('"First"');
});

test('creates a diagram from the menu for new files', async ({ vscode }) => {
  const { page } = vscode;
  const create = async (name: string) => {
    await vscode.chooseAfter('Create: New File...', 'BrainTornado Diagram');
    const field = page.locator('.quick-input-widget input').first();
    await expect(field).toHaveValue(/diagram\.braintornado$/);
    await field.fill(join(vscode.folder, name));
    await page.keyboard.press('Enter');
  };
  // The ending may be left out.
  await create('ideas');
  await expect(idea(vscode, 'ideas')).toBeVisible();
  expect(await vscode.read('ideas.braintornado')).toBe('');

  // VS Code asks about replacing a file, but it is only opened.
  await vscode.run('View: Close Editor');
  await create('launch');
  await expect(page.locator('.quick-input-widget')).toContainText('already exists');
  await page.keyboard.press('Enter');
  await expect(idea(vscode, 'Goals')).toBeVisible();
  expect(await vscode.read(FILE)).toBe(SAMPLE);
});

test('a damaged file can be opened as text', async ({ vscode }) => {
  await vscode.open('broken.braintornado');
  await expect(vscode.diagram().getByRole('alert')).toContainText('not valid JSON');
  await vscode.diagram().getByRole('button', { name: 'Open as text' }).click();
  await expect(vscode.page.locator('.monaco-editor .view-lines')).toContainText('"a"');
  expect(await vscode.read('broken.braintornado')).toBe('{ "a": 1');
});

test('offers the tools for AI assistants', async ({ vscode }) => {
  const { page } = vscode;
  // Older versions ask an extension only when it runs, or when a chat is opened.
  await vscode.open(FILE);
  await vscode.chooseAfter('MCP: List Servers', 'BrainTornado');
  await vscode.choose('Start Server');
  // While VS Code is busy, it can show another log first.
  await expect(async () => {
    await vscode.chooseAfter('MCP: List Servers', 'BrainTornado');
    await vscode.choose('Show Output');
    const log = page.locator('.output-view .view-lines');
    await expect(log).toContainText(/Discovered\s7\stools/, { timeout: 3_000 });
  }).toPass();
});

test('shows what an assistant does, and can take it back', async ({ vscode }) => {
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  addAsAssistant(vscode);
  await expect(idea(vscode, 'From the assistant')).toBeVisible();
  await expect(idea(vscode, 'Goals')).toHaveAttribute('aria-selected', 'true');
  await expect(unsaved(vscode)).toHaveCount(0);
  await vscode.page.keyboard.press('Control+z');
  await expect(idea(vscode, 'From the assistant')).toHaveCount(0);
});

test('never overwrites the work of an assistant without asking', async ({ vscode }) => {
  const { keyboard } = vscode.page;
  await vscode.open(FILE);
  await idea(vscode, 'Goals').click();
  await keyboard.press('Tab');
  await keyboard.type('Mine');
  await keyboard.press('Enter');
  await expect(unsaved(vscode)).toHaveCount(1);
  addAsAssistant(vscode);
  await keyboard.press('Control+s');
  // VS Code can show other messages too, for example when it runs as root.
  const messages = vscode.page.locator('.notification-toast');
  await expect(messages.filter({ hasText: 'Failed to save' })).toBeVisible();
  expect(await vscode.read(FILE)).toContain('From the assistant');
  await expect(idea(vscode, 'Mine')).toBeVisible();
});

/** Uses the packed server as an assistant would. */
function addAsAssistant({ folder }: VsCode): void {
  const params = {
    name: 'add_ideas',
    arguments: { file: FILE, parent_id: 'idea-2', ideas: '- From the assistant' },
  };
  const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params });
  const { stdout } = spawnSync(process.execPath, ['dist/vscode/mcp.mjs', folder], { input });
  expect(stdout.toString()).toContain('"isError":false');
}
