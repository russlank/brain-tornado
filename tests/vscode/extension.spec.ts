import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
  const entries = page.locator('.quick-input-list .monaco-list-row');
  await expect(async () => {
    // The list does not grow while it is open.
    await vscode.run('MCP: List Servers');
    await entries.filter({ hasText: 'BrainTornado' }).click({ timeout: 2_000 });
  }).toPass();
  await entries.filter({ hasText: 'Start Server' }).click();
  await expect(page.locator('.output-view .view-lines')).toContainText(/Discovered\s6\stools/);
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
