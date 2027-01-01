import { spawn, type ChildProcess } from 'node:child_process';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const SERVER = 'http://127.0.0.1:4175';

let name: string;
test.beforeEach(() => {
  name = `test-${Math.random().toString(36).slice(2)}`;
});

async function open(context: BrowserContext, server = SERVER): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${server}/examples/server/index.html?document=${name}`);
  await expectSaved(page);
  return page;
}

const expectSaved = (page: Page) =>
  expect(page.locator('#state')).toHaveText(`“${name}” is saved on the server`);
const idea = (page: Page, title: string) =>
  page.getByRole('treeitem', { name: title, exact: true });

async function add(page: Page, parent: string, title: string): Promise<void> {
  await idea(page, parent).click();
  await page.keyboard.press('Tab');
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
}

async function rename(page: Page, from: string, to: string): Promise<void> {
  await idea(page, from).click();
  await page.keyboard.press('F2');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(to);
  await page.keyboard.press('Enter');
}

test('two pages show the same document, also after undo and loading again', async ({ context }) => {
  const one = await open(context);
  const two = await open(context);
  await add(one, name, 'Place');
  await expect(idea(two, 'Place')).toBeVisible();
  await add(two, 'Place', 'Library');
  await expect(idea(one, 'Library')).toBeVisible();
  await two.keyboard.press('ControlOrMeta+z');
  await expect(idea(one, 'Library')).toHaveCount(0);
  await expectSaved(two);
  await one.reload();
  await expect(one.getByRole('treeitem')).toHaveCount(2);
});

test('edits without a connection are sent later, except where they no longer fit', async ({
  context,
}) => {
  const one = await open(context);
  await add(one, name, 'Place');
  await add(one, name, 'Helpers');
  const two = await open(context);
  await expect(idea(two, 'Helpers')).toBeVisible();

  // Nothing of this page reaches the server, which still sends what the other one does.
  await two.route('**/commands', (route) => route.abort());
  await rename(two, 'Place', 'Where');
  await expect(two.locator('#state')).toContainText('Edits that wait here: 1');
  await rename(two, 'Helpers', 'Who');
  await rename(one, 'Helpers', 'People');
  await expectSaved(one);
  await two.unroute('**/commands');

  await expectSaved(two);
  for (const page of [one, two]) {
    await expect(idea(page, 'Where')).toBeVisible();
    await expect(idea(page, 'People')).toBeVisible();
    await expect(page.getByRole('treeitem')).toHaveCount(3);
  }
  await expect(two.locator('#message')).toContainText('1 could not be repeated');
});

test('pages go on while the server is away, and the first one to come back wins', async ({
  context,
}, { parallelIndex }) => {
  const port = `${4180 + parallelIndex}`;
  const address = `http://127.0.0.1:${port}`;
  const files = ['--port', port, '--data', `dist/server-test-data/${name}`];
  const start = async () => {
    const server = spawn(process.execPath, ['examples/server/start.ts', ...files]);
    await new Promise((resolve) => server.stdout.once('data', resolve));
    return server;
  };
  const stop = (server: ChildProcess) =>
    new Promise((resolve) => server.once('exit', resolve) && server.kill());

  let server = await start();
  try {
    const one = await open(context, address);
    await add(one, name, 'Place');
    const two = await open(context, address);
    await expect(idea(two, 'Place')).toBeVisible();

    await stop(server);
    for (const page of [one, two])
      await expect(page.locator('#state')).toContainText('No connection');
    await add(one, 'Place', 'Library');
    await rename(one, 'Place', 'One');
    await rename(two, 'Place', 'Two');
    server = await start();

    for (const page of [one, two]) await expectSaved(page);
    const title = (await idea(one, 'One').count()) > 0 ? 'One' : 'Two';
    for (const page of [one, two]) await expect(idea(page, title)).toBeVisible();
    const messages = await Promise.all(
      [one, two].map((page) => page.locator('#message').textContent()),
    );
    expect(messages.filter((message) => message?.includes('could not be repeated'))).toHaveLength(
      1,
    );
  } finally {
    await stop(server);
  }
});
