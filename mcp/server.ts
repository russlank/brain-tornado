import type { Tool } from './tool.ts';

/** In this version, every request tells its version and what the client can do. */
const CURRENT = '2026-07-28';
/** Before, the client said that once, in `initialize`. For these tools there is no other difference. */
const WITH_HANDSHAKE = ['2025-11-25', '2025-06-18', '2025-03-26'];
/** The tools change only with the program. */
const CACHING = { ttlMs: 3_600_000, cacheScope: 'public' };

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const UNSUPPORTED_VERSION = -32022;

type Json = Readonly<Record<string, unknown>>;

export interface ServerOptions {
  readonly name: string;
  readonly title: string;
  readonly version: string;
  /** Tells an assistant how to use the tools. */
  readonly instructions: string;
  readonly tools: readonly Tool[];
}

/** An error in the protocol, in contrast to one of a tool. */
class ProtocolError extends Error {
  readonly code: number;
  readonly data: Json | undefined;

  constructor(code: number, message: string, data?: Json) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

/** The part of MCP that a server with only tools needs. It keeps nothing between two messages. */
export class McpServer {
  readonly #info: Json;
  readonly #instructions: string;
  readonly #tools: ReadonlyMap<string, Tool>;

  constructor({ name, title, version, instructions, tools }: ServerOptions) {
    this.#info = { name, title, version };
    this.#instructions = instructions;
    this.#tools = new Map(tools.map((tool) => [tool.description.name, tool]));
  }

  /** The answer to a message, both as JSON. Notifications get none. */
  answer(text: string): string | undefined {
    let id: unknown = null;
    try {
      const message = parse(text);
      if (!('id' in message)) return undefined;
      id = message['id'];
      const result = this.#handle(message['method'], objectFrom(message['params']) ?? {});
      return JSON.stringify({ jsonrpc: '2.0', id, result });
    } catch (error) {
      if (!(error instanceof ProtocolError)) throw error;
      const { code, message, data } = error;
      return JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: { code, message, ...(data && { data }) },
      });
    }
  }

  #handle(method: unknown, params: Json): Json {
    const meta: Json = objectFrom(params['_meta']) ?? {};
    const version = meta['io.modelcontextprotocol/protocolVersion'];
    if (version === undefined) return this.#handleWithHandshake(method, params);
    if (version !== CURRENT) {
      throw new ProtocolError(UNSUPPORTED_VERSION, 'Unsupported protocol version', {
        supported: [CURRENT],
        requested: version,
      });
    }
    if (!objectFrom(meta['io.modelcontextprotocol/clientCapabilities'])) {
      throw new ProtocolError(INVALID_PARAMS, 'The capabilities of the client are missing.');
    }
    return {
      resultType: 'complete',
      ...this.#handleCurrent(method, params),
      _meta: { 'io.modelcontextprotocol/serverInfo': this.#info },
    };
  }

  #handleCurrent(method: unknown, params: Json): Json {
    switch (method) {
      case 'server/discover':
        return {
          supportedVersions: [CURRENT],
          capabilities: { tools: {} },
          instructions: this.#instructions,
          ...CACHING,
        };
      case 'tools/list':
        return { ...this.#list(), ...CACHING };
      default:
        return this.#handleShared(method, params);
    }
  }

  #handleWithHandshake(method: unknown, params: Json): Json {
    switch (method) {
      case 'initialize': {
        const wanted = params['protocolVersion'];
        return {
          protocolVersion: WITH_HANDSHAKE.find((known) => known === wanted) ?? WITH_HANDSHAKE[0],
          capabilities: { tools: {} },
          serverInfo: this.#info,
          instructions: this.#instructions,
        };
      }
      case 'ping':
        return {};
      case 'tools/list':
        return this.#list();
      default:
        return this.#handleShared(method, params);
    }
  }

  #handleShared(method: unknown, params: Json): Json {
    if (method === 'tools/call') return this.#call(params);
    throw new ProtocolError(METHOD_NOT_FOUND, `Unknown method: ${String(method)}`);
  }

  #list(): Json {
    return { tools: [...this.#tools.values()].map(({ description }) => description) };
  }

  /** What goes wrong in a tool is an answer for the assistant, which can then do it differently. */
  #call({ name, arguments: input = {} }: Json): Json {
    const tool = this.#tools.get(String(name));
    if (!tool) throw new ProtocolError(INVALID_PARAMS, `Unknown tool: ${String(name)}`);
    try {
      return { content: [{ type: 'text', text: tool.run(input) }], isError: false };
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      return { content: [{ type: 'text', text }], isError: true };
    }
  }
}

function parse(text: string): Json {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ProtocolError(PARSE_ERROR, 'This is not valid JSON.');
  }
  const message = objectFrom(value);
  if (typeof message?.['method'] !== 'string') {
    throw new ProtocolError(INVALID_REQUEST, 'This is not a request.');
  }
  return message;
}

function objectFrom(value: unknown): Json | undefined {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  return isObject ? (value as Json) : undefined;
}
