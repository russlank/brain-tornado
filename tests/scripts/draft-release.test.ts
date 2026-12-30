import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';

const SCRIPT = resolve('scripts/draft-release.ts');
const CHANGELOG =
  '# Changelog\n\n## [0.2.0] - later\n\n[New](docs/a.md), [old](https://b.c)\n\n## [0.1.0] - today\n\nFirst\n';

let folder: string;
let server: Server;
let existing: object[];
let posts: { url: string; body: string }[];

/** Stands in for GitHub and records what is sent to it. */
beforeEach(async () => {
  existing = [];
  posts = [];
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const url = request.url ?? '';
      if (request.method === 'POST') posts.push({ url, body: Buffer.concat(chunks).toString() });
      const created = { html_url: 'the-draft', upload_url: `${address()}/upload{?name,label}` };
      response.end(JSON.stringify(request.method === 'POST' ? created : existing));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  folder = await mkdtemp(join(tmpdir(), 'draft-release-'));
  await mkdir(join(folder, 'dist/release'), { recursive: true });
  await writeFile(join(folder, 'CHANGELOG.md'), CHANGELOG);
  await writeFile(join(folder, 'dist/release/app.tar.gz'), 'content');
});

afterEach(async () => {
  server.close();
  await rm(folder, { recursive: true });
});

function address(): string {
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function run(tag: string): Promise<{ code: number | null; output: string }> {
  const GITHUB = { GITHUB_API_URL: address(), GITHUB_REPOSITORY: 'a/b', GITHUB_TOKEN: 'secret' };
  const child = spawn(process.execPath, [SCRIPT, tag, 'abc'], {
    cwd: folder,
    env: { ...process.env, ...GITHUB },
  });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  return new Promise((done) => child.on('close', (code) => done({ code, output })));
}

test('creates a draft with the notes of the version and uploads the files', async () => {
  expect(await run('v0.1.0')).toMatchObject({ code: 0 });
  expect(posts.map(({ url }) => url)).toEqual(['/repos/a/b/releases', '/upload?name=app.tar.gz']);
  expect(JSON.parse(posts[0]?.body ?? '')).toMatchObject({
    tag_name: 'v0.1.0',
    target_commitish: 'abc',
    body: 'First',
    draft: true,
  });
  expect(posts[1]?.body).toBe('content');
});

test('gives links to files the address of the released version', async () => {
  expect(await run('v0.2.0')).toMatchObject({ code: 0 });
  expect(JSON.parse(posts[0]?.body ?? '')).toMatchObject({
    body: '[New](https://github.com/a/b/blob/v0.2.0/docs/a.md), [old](https://b.c)',
  });
});

test('leaves an existing release alone', async () => {
  existing = [{ tag_name: 'v0.1.0', html_url: 'the-old-one' }];
  const { code, output } = await run('v0.1.0');
  expect(code).toBe(1);
  expect(output).toContain('already has a release: the-old-one');
  expect(output).not.toContain('secret');
  expect(posts).toEqual([]);
});

test('refuses a version without release notes', async () => {
  expect(await run('v0.3.0')).toMatchObject({ code: 1 });
  expect(posts).toEqual([]);
});
