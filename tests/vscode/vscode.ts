import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { _electron, expect, test as base, type FrameLocator, type Page } from '@playwright/test';
import packageJson from '../../package.json' with { type: 'json' };

const FOLDER = resolve(process.env['VSCODE_FOLDER'] ?? '');
const EXTENSION = resolve(`dist/brain-tornado-vscode-${packageJson.version}.vsix`);
const SETTINGS = {
  'workbench.startupEditor': 'none',
  'workbench.secondarySideBar.defaultVisibility': 'hidden',
  'chat.commandCenter.enabled': false,
  'window.commandCenter': false,
  'telemetry.telemetryLevel': 'off',
  'update.mode': 'none',
  'extensions.autoUpdate': false,
  'extensions.ignoreRecommendations': true,
  // These would reach out to the network.
  'workbench.enableExperiments': false,
  'git.enabled': false,
  'files.simpleDialog.enable': true,
};

/** VS Code with the packed extension and a folder of its own. */
export class VsCode {
  readonly page: Page;
  readonly folder: string;

  constructor(page: Page, folder: string) {
    this.page = page;
    this.folder = folder;
  }

  write(name: string, text: string): Promise<void> {
    return writeFile(join(this.folder, name), text);
  }

  read(name: string): Promise<string> {
    return readFile(join(this.folder, name), 'utf8');
  }

  /** Opens a file as a diagram. Right after the start, VS Code does not know its extensions yet. */
  async open(name: string): Promise<void> {
    await expect(async () => {
      await this.page.getByRole('treeitem', { name }).dblclick();
      const diagram = this.page.locator('iframe.webview');
      await diagram.waitFor({ timeout: 2_000 }).catch(async (error: unknown) => {
        await this.page.keyboard.press('Control+w');
        throw error;
      });
    }).toPass();
  }

  async run(command: string): Promise<void> {
    await this.page.keyboard.press('F1');
    await this.page.locator('.quick-input-widget input').first().fill(`>${command}`);
    await this.choose(command);
  }

  /** Clicks an entry of the list that VS Code opens at the top. */
  async choose(entry: string): Promise<void> {
    const entries = this.page.locator('.quick-input-list .monaco-list-row');
    await entries.filter({ hasText: entry }).first().click({ timeout: 3_000 });
  }

  /** Right after the start, such a list can be incomplete or close by itself, so this tries again. */
  async chooseAfter(command: string, entry: string): Promise<void> {
    await expect(async () => {
      await this.run(command);
      await this.choose(entry);
    }).toPass();
  }

  /** VS Code puts the page of an extension into a frame inside a frame. */
  diagram(index = 0): FrameLocator {
    return this.page.frameLocator('iframe.webview').nth(index).frameLocator('#active-frame');
  }
}

interface TestFixtures {
  files: Record<string, string>;
  theme: string;
  vscode: VsCode;
}

export const test = base.extend<TestFixtures, { display: string }>({
  /** A screen that nobody sees. On a shared one, each VS Code that opens would take the focus. */
  display: [
    // eslint-disable-next-line no-empty-pattern -- Playwright needs a pattern here.
    async ({}, use) => {
      const screen = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1280x800x24'], {
        stdio: ['ignore', 'ignore', 'inherit', 'pipe'],
      });
      const [number] = (await once(screen.stdio[3] as Readable, 'data')) as [Buffer];
      await use(`:${number.toString().trim()}`);
      screen.kill();
    },
    { scope: 'worker' },
  ],
  files: [{}, { option: true }],
  theme: ['Default Light Modern', { option: true }],
  vscode: async ({ display, files, theme }, use) => {
    const home = await mkdtemp(join(tmpdir(), 'vscode-'));
    const [workspace, user] = [join(home, 'workspace'), join(home, 'user')];
    await mkdir(workspace);
    await mkdir(join(user, 'User'), { recursive: true });
    await writeFile(
      join(user, 'User/settings.json'),
      JSON.stringify({ ...SETTINGS, 'workbench.colorTheme': theme }),
    );
    for (const [name, text] of Object.entries(files)) await writeFile(join(workspace, name), text);
    const folders = [`--user-data-dir=${user}`, `--extensions-dir=${join(home, 'extensions')}`];
    execFileSync(join(FOLDER, 'bin/code'), [...folders, '--install-extension', EXTENSION], {
      // Otherwise VS Code would ask a question on Windows with WSL.
      env: { ...process.env, DONT_PROMPT_WSL_INSTALL: '1' },
      stdio: 'pipe',
    });
    const application = await _electron.launch({
      env: { ...process.env, DISPLAY: display } as Record<string, string>,
      executablePath: join(FOLDER, 'code'),
      args: [
        ...folders,
        '--no-sandbox',
        '--disable-gpu',
        // Containers of pipelines have little shared memory.
        '--disable-dev-shm-usage',
        '--disable-workspace-trust',
        '--skip-welcome',
        '--skip-release-notes',
        workspace,
      ],
    });
    try {
      const page = await application.firstWindow();
      await page.getByRole('treeitem').first().waitFor();
      await use(new VsCode(page, workspace));
    } finally {
      await application.close();
      await rm(home, { recursive: true, force: true });
    }
  },
});
