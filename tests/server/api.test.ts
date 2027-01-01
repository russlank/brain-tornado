import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApi } from '../../examples/server/api.ts';
import type { StoredDocument } from '../../examples/server/shared-document.ts';

let folder: string;
let server: Server;
let address: string;

async function start(): Promise<void> {
  const api = createApi(folder);
  server = createServer((request, response) => void api(request, response));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/documents`;
}

async function stop(): Promise<void> {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'brain-tornado-'));
  await start();
});
afterEach(async () => {
  await stop();
  await rm(folder, { recursive: true });
});

const read = async (name = 'plan') =>
  (await (await fetch(`${address}/${name}`)).json()) as StoredDocument;
const post = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${address}/plan/commands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const rename = (nodeId: string, title: string) => ({
  type: 'update-node',
  nodeId,
  changes: { title },
});

test('an edit is stored before it is confirmed, and survives a restart', async () => {
  const { revision, document } = await read();
  expect([revision, document.nodes[document.rootId]?.title]).toEqual([0, 'plan']);
  // Looking at a document leaves nothing behind.
  expect(await readdir(folder)).toEqual([]);

  const response = await post({ command: rename(document.rootId, 'Plan B'), expectedRevision: 0 });
  expect([response.status, await response.json()]).toEqual([
    200,
    { ok: true, changed: true, revision: 1, created: [] },
  ]);
  const content = await read();
  expect(JSON.parse(await readFile(join(folder, 'plan.json'), 'utf8'))).toEqual(content);

  await stop();
  await start();
  expect(await read()).toEqual(content);
  expect((await post({ command: rename(document.rootId, 'C'), expectedRevision: 0 })).status).toBe(
    409,
  );
});

test('edits at the same time are all stored', async () => {
  const { rootId } = (await read()).document;
  const add = (title: string) =>
    post({ command: { type: 'add-child', parentId: rootId, node: { title } } });
  const titles = Array.from({ length: 20 }, (_, i) => `Idea ${i}`);
  const answers = await Promise.all(titles.map(add));
  expect(answers.every(({ ok }) => ok)).toBe(true);
  const stored = JSON.parse(await readFile(join(folder, 'plan.json'), 'utf8')) as StoredDocument;
  expect(stored.revision).toBe(20);
  expect(Object.keys(stored.document.nodes)).toHaveLength(21);
});

test('a follower gets the document and then every change', async () => {
  const { rootId } = (await read()).document;
  const abort = new AbortController();
  const response = await fetch(`${address}/plan/events`, { signal: abort.signal });
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  const until = async (end: string) => {
    while (!text.includes(end)) text += (await reader?.read())?.value ?? '';
  };
  await until('\n\n');
  await post({ command: rename(rootId, 'New'), origin: 'me' });
  await until('"New"');
  const messages = [...text.matchAll(/^event: (.*)\ndata: (.*)$/gm)].map(([, type, data]) => [
    type,
    JSON.parse(data ?? '') as unknown,
  ]);
  expect(messages).toMatchObject([
    ['document', { revision: 0, document: { rootId } }],
    [
      'changes',
      { revision: 1, origin: 'me', changes: [{ nodeId: rootId, after: { title: 'New' } }] },
    ],
  ]);
  abort.abort();
});

test('wrong requests are refused and change nothing', async () => {
  const before = await read();
  const command = rename(before.document.rootId, 'X');
  const status = async (answer: Promise<Response>) => (await answer).status;
  expect(await status(post('{'))).toBe(400);
  expect(await status(post('null'))).toBe(422);
  expect(await status(post({ command, origin: {} }))).toBe(400);
  expect(await status(post({ command: rename('unknown', 'X') }))).toBe(422);
  expect(await status(post(`"${'x'.repeat(10_000_001)}"`))).toBe(413);
  expect(await status(fetch(`${address}/plan/commands`))).toBe(405);
  expect(await status(fetch(`${address}/Plan_1`))).toBe(404);
  expect(await status(fetch(`${address}/..%2Fplan`))).toBe(404);
  expect(await read()).toEqual(before);
});

test('pages from elsewhere are refused', async () => {
  const { document } = await read();
  const command = rename(document.rootId, 'X');
  expect((await post({ command }, { Origin: 'https://example.com' })).status).toBe(403);
  // What a form on another page can send without asking.
  expect((await post({ command }, { 'Content-Type': 'text/plain' })).status).toBe(415);
  // `fetch` does not let us choose the host.
  const status = await new Promise((resolve) =>
    httpRequest(`${address}/plan`, { headers: { Host: 'example.com' } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).end(),
  );
  expect(status).toBe(403);
});

test('a damaged file is reported and not replaced', async () => {
  const report = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await writeFile(join(folder, 'plan.json'), '{ "revision": 1 }');
  expect((await fetch(`${address}/plan`)).status).toBe(500);
  expect(await readFile(join(folder, 'plan.json'), 'utf8')).toBe('{ "revision": 1 }');
  expect(report).toHaveBeenCalledOnce();
  report.mockRestore();
});
