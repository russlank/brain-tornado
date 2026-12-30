import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test } from 'vitest';

let server: Server;
let requests: { call: string; token: string | undefined; body: Record<string, string> }[];
let status: number;

/** Stands in for Docker Hub and records what is sent to it. */
beforeEach(async () => {
  requests = [];
  status = 200;
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      const { method, url, headers } = request;
      requests.push({
        call: `${method} ${url}`,
        token: headers.authorization,
        body: JSON.parse(body) as Record<string, string>,
      });
      response.statusCode = status;
      response.end(JSON.stringify({ access_token: 'short-lived' }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});

afterEach(() => server.close());

function update(tag: string): Promise<{ ok: boolean; output: string }> {
  const { port } = server.address() as AddressInfo;
  const env = {
    ...process.env,
    DOCKERHUB_API_URL: `http://127.0.0.1:${port}`,
    DOCKERHUB_USERNAME: 'somebody',
    DOCKERHUB_TOKEN: 'secret-token',
  };
  const child = spawn(process.execPath, ['scripts/update-docker-hub-page.ts', tag], { env });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  return new Promise((done) => child.on('close', (code) => done({ ok: code === 0, output })));
}

test('replaces the page with the file', async () => {
  expect(await update('v1.2.3')).toMatchObject({ ok: true });
  expect(requests.map(({ call }) => call)).toEqual([
    'POST /auth/token',
    'PATCH /repositories/russlank/brain-tornado/',
  ]);
  expect(requests[1]?.token).toBe('Bearer short-lived');
  expect(requests[1]?.body).toEqual({
    full_description: readFileSync('deploy/dockerhub/README.md', 'utf8'),
  });
});

test('leaves the page alone for a preview', async () => {
  expect(await update('v1.2.3-rc.1')).toMatchObject({ ok: true });
  expect(requests).toEqual([]);
});

test('fails without showing the token when Docker Hub refuses', async () => {
  status = 401;
  const { ok, output } = await update('v1.2.3');
  expect(ok).toBe(false);
  expect(output).toContain('POST /auth/token: 401');
  expect(output).not.toContain('secret-token');
});
