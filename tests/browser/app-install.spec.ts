import { readdir, readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';

const FOLDER = 'dist/app';
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

/** The built application on a server of its own, which can go away and offer another version. */
class TestServer {
  readonly files = new Map<string, Buffer | string>();
  #server: Server | undefined;
  #port = 0;

  async start(): Promise<string> {
    if (this.files.size === 0) {
      for (const entry of await readdir(FOLDER, { recursive: true, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name);
        if (entry.isFile()) this.files.set(path.slice(FOLDER.length + 1), await readFile(path));
      }
    }
    const server = createServer((request, response) => {
      const path = new URL(request.url ?? '', 'http://x').pathname;
      const name = path.replace(/^\/folder\//, '') || 'index.html';
      const file = path.startsWith('/folder/') ? this.files.get(name) : undefined;
      response.writeHead(file === undefined ? 404 : 200, {
        'content-type': TYPES[extname(name)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      });
      response.end(file);
    });
    await new Promise<void>((resolve) => server.listen(this.#port, '127.0.0.1', resolve));
    this.#server = server;
    this.#port = (server.address() as AddressInfo).port;
    // Not at the top, because the application must work in any folder.
    return `http://127.0.0.1:${this.#port}/folder/`;
  }

  async stop(): Promise<void> {
    const server = this.#server;
    this.#server = undefined;
    if (!server) return;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }

  edit(name: string, change: (content: string) => string): void {
    this.files.set(name, change(String(this.files.get(name))));
  }

  /** The same application with another number, and a page that can be recognized. */
  offerVersion(version: string): void {
    this.files.set('version.json', JSON.stringify({ version, commit: '' }));
    this.edit('index.html', (page) => page.replace('<body>', `<body data-new="${version}">`));
    this.edit('service-worker.js', (worker) => `${worker}// ${version}`);
    // As in a real build, the cache has a name of its own.
    this.edit('service-worker.js', (worker) => worker.replace(/[0-9a-f]{16}/, version.padEnd(16)));
  }
}

const test = base.extend<{ server: TestServer; address: string }>({
  // Playwright wants to see this pattern, also when nothing is needed.
  // eslint-disable-next-line no-empty-pattern
  server: async ({}, use) => {
    const server = new TestServer();
    await use(server);
    await server.stop();
  },
  address: async ({ server }, use) => use(await server.start()),
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const update = (page: Page) => page.locator('#update-status');
const node = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

/** Opens the application and waits until its files are kept on the device. */
async function openInstalled(page: Page, address: string) {
  await page.goto(address);
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
}

test('has what browsers need to install it', async ({ page, request, address }) => {
  await page.goto(address);
  const link = await page.locator('link[rel="manifest"]').getAttribute('href');
  const url = new URL(link ?? '', address);
  const manifest = JSON.parse(await (await request.get(url.href)).text()) as {
    start_url: string;
    icons: { src: string; sizes: string; purpose: string }[];
    file_handlers: { accept: Record<string, string[]> }[];
  };
  expect(new URL(manifest.start_url, url).href).toBe(address);
  expect(Object.values(manifest.file_handlers[0]?.accept ?? {})).toEqual([['.braintornado']]);
  expect(manifest.icons.map(({ sizes, purpose }) => `${sizes} ${purpose}`)).toEqual([
    '192x192 any',
    '512x512 any',
    '512x512 maskable',
  ]);
  for (const { src, sizes } of manifest.icons) {
    const size = await page.evaluate(async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      return `${image.width}x${image.height}`;
    }, new URL(src, url).href);
    expect(size).toBe(sizes);
  }
});

test('the server under test delivers what is needed to install it', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium shows the manifest that it has read.');
  // At the address of the other tests, so that the rules of the container image count too.
  await openInstalled(page, '/');
  const browser = await page.context().newCDPSession(page);
  const { data, errors } = await browser.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  expect(data).toContain('"BrainTornado"');
});

test('starts without a connection', async ({ page, server, address }) => {
  await openInstalled(page, address);
  await server.stop();
  await page.goto(address);
  await expect(node(page, 'New idea')).toBeVisible();
  await page.keyboard.press('F1');
  await button(page, 'Check for updates').click();
  await expect(page.locator('#check-result')).toHaveText('No answer. Try again later.');
  await button(page, 'Open the sample').click();
  await expect(node(page, 'Herbs')).toBeVisible();
  await expect(update(page)).toBeEmpty();
});

test('offers a newer version, and uses it only after loading again', async ({
  page,
  server,
  address,
}) => {
  await openInstalled(page, address);
  await page.keyboard.press('F1');
  await button(page, 'Check for updates').click();
  await expect(page.locator('#check-result')).toHaveText('This is the newest version.');
  server.offerVersion('99.0.0');
  await button(page, 'Check for updates').click();
  await expect(page.locator('#check-result')).toContainText('A newer version is ready.');
  await page.keyboard.press('Escape');
  await expect(update(page)).toHaveText('Version 99.0.0 is ready.');
  await expect(page.locator('body')).not.toHaveAttribute('data-new');
  await button(page, 'Reload').click();
  await expect(page.locator('body')).toHaveAttribute('data-new', '99.0.0');
  // The previous version is no longer kept.
  expect(await page.evaluate(async () => (await caches.keys()).length)).toBe(1);
});

test('finds a newer version at the start and every hour', async ({ page, server, address }) => {
  await openInstalled(page, address);
  server.offerVersion('99.0.0');
  await page.clock.install();
  await page.goto(address);
  await expect(update(page)).toHaveText('Version 99.0.0 is ready.');
  await button(page, 'Later').click();
  await expect(update(page)).toBeEmpty();
  await page.clock.runFor(3_600_000);
  await expect(update(page)).toHaveText('Version 99.0.0 is ready.');
});

test('keeps the old version while the new one is incomplete', async ({ page, server, address }) => {
  await openInstalled(page, address);
  server.offerVersion('99.0.0');
  const script = [...server.files.keys()].find((name) => /assets\/index-.*\.js$/.test(name)) ?? '';
  const content = server.files.get(script);
  server.files.delete(script);
  await page.keyboard.press('F1');
  await button(page, 'Check for updates').click();
  await expect(page.locator('#check-result')).toHaveText('No answer. Try again later.');
  await expect(update(page)).toBeEmpty();
  await page.goto(address);
  await expect(node(page, 'New idea')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-new');

  server.files.set(script, content ?? '');
  await page.keyboard.press('F1');
  await button(page, 'Check for updates').click();
  await expect(page.locator('#check-result')).toContainText('A newer version is ready.');
});

test('does not leave unsaved work without asking', async ({ page, server, address }) => {
  await openInstalled(page, address);
  server.offerVersion('99.0.0');
  await button(page, 'Add child').click();
  await page.keyboard.type('Mine');
  await page.keyboard.press('Enter');
  await page.keyboard.press('F1');
  await button(page, 'Check for updates').click();
  await expect(page.locator('#check-result')).toContainText('A newer version is ready.');
  await page.keyboard.press('Escape');
  const questions: string[] = [];
  page.on('dialog', (question) => {
    questions.push(question.type());
    void question.dismiss();
  });
  await button(page, 'Reload').click();
  await expect.poll(() => questions).toEqual(['beforeunload']);
  await expect(node(page, 'Mine')).toBeVisible();
});
