import { spawnSync } from 'node:child_process';
import { expect, test } from 'vitest';
import { McpServer } from '../../mcp/server.ts';
import { defineTool } from '../../mcp/tool.ts';

const META = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
};
const greet = defineTool({
  name: 'greet',
  title: 'Greet',
  description: 'Says hello.',
  effect: 'reads',
  fields: { name: { type: 'string', description: 'Who' } },
  run: ({ name }) => `Hello ${name}`,
});
const server = new McpServer({
  name: 'test',
  title: 'Test',
  version: '1.0.0',
  instructions: 'Be kind.',
  tools: [greet],
});

function send(method: string, params?: object): Record<string, unknown> {
  const answer = server.answer(JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }));
  return JSON.parse(answer ?? 'null');
}
const sendCurrent = (method: string, params: object = {}) =>
  send(method, { _meta: META, ...params });

test('tells current clients what it can do', () => {
  const { result } = sendCurrent('server/discover');
  expect(result).toMatchObject({
    resultType: 'complete',
    supportedVersions: ['2026-07-28'],
    capabilities: { tools: {} },
    instructions: 'Be kind.',
  });
  expect(sendCurrent('tools/list')['result']).toMatchObject({
    tools: [{ name: 'greet', inputSchema: { required: ['name'] } }],
    cacheScope: 'public',
  });
});

test('greets older clients in their version, or else in its newest of that kind', () => {
  const versionFor = (protocolVersion: string) => send('initialize', { protocolVersion })['result'];
  expect(versionFor('2025-06-18')).toMatchObject({ protocolVersion: '2025-06-18' });
  expect(versionFor('2024-01-01')).toMatchObject({ protocolVersion: '2025-11-25' });
  expect(send('ping')['result']).toEqual({});
  expect(send('tools/list')['result']).toEqual({ tools: [greet.description] });
});

test('calls a tool, and returns its errors as an answer', () => {
  const call = (input: object) =>
    sendCurrent('tools/call', { name: 'greet', arguments: input })['result'];
  expect(call({ name: 'Ada' })).toMatchObject({
    content: [{ type: 'text', text: 'Hello Ada' }],
    isError: false,
  });
  expect(call({})).toMatchObject({ isError: true });
});

test('answers wrong messages with an error, and notifications not at all', () => {
  expect(JSON.parse(server.answer('{') ?? '')).toMatchObject({ id: null, error: { code: -32700 } });
  expect(JSON.parse(server.answer('[]') ?? '')).toMatchObject({ error: { code: -32600 } });
  expect(sendCurrent('unknown')).toMatchObject({ id: 1, error: { code: -32601 } });
  expect(sendCurrent('tools/call', { name: 'x' })).toMatchObject({ error: { code: -32602 } });
  const [versionKey] = Object.keys(META);
  const other = { ...META, [versionKey as string]: '1900-01-01' };
  expect(send('tools/list', { _meta: other })).toMatchObject({
    error: { code: -32022, data: { supported: ['2026-07-28'], requested: '1900-01-01' } },
  });
  expect(server.answer('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toBeUndefined();
});

test('runs as a program until its input ends', () => {
  const messages = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } },
    { method: 'notifications/initialized' },
    {
      id: 2,
      method: 'tools/call',
      params: { name: 'read_ideas', arguments: { file: 'product-launch.braintornado', depth: 0 } },
    },
  ];
  const { stdout, stderr, status } = spawnSync(
    process.execPath,
    ['mcp/main.ts', 'examples/documents'],
    {
      input: messages.map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n'),
      encoding: 'utf8',
    },
  );
  expect({ stderr, status }).toEqual({ stderr: '', status: 0 });
  const answers = stdout.trim().split('\n');
  expect(answers).toHaveLength(2);
  expect(answers[1]).toContain('Product launch');
});
