import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { DocumentCommand, NodeChange } from '../../src/headless.ts';
import { SharedDocument } from './shared-document.ts';

const MAX_REQUEST_SIZE = 10_000_000;
const LOCAL_NAMES = ['localhost', '127.0.0.1'];

/** The body of a request that edits a document. */
export interface EditRequest {
  readonly command: DocumentCommand;
  readonly expectedRevision?: number;
  /** Comes back with the changes, so that a client recognizes its own. */
  readonly origin?: string;
}

/** What all connected clients get after an edit. */
export interface ChangesMessage {
  readonly revision: number;
  readonly origin: string | undefined;
  readonly changes: readonly NodeChange[];
}

/**
 * Answers the requests below `/api/documents/<name>`:
 *
 * - `GET` the document
 * - `GET /events` the document, and then the changes of every edit, as server-sent events
 * - `POST /commands` an edit
 *
 * Returns false for other requests. There are no users and no passwords, so it must be reachable
 * only from the same computer.
 */
export function createApi(folder: string) {
  const documents = new Map<string, Promise<SharedDocument>>();

  /** The promise is kept, so that two requests at the same time get the same document. */
  function open(name: string): Promise<SharedDocument> {
    const known = documents.get(name);
    if (known) return known;
    const opened = SharedDocument.open(join(folder, `${name}.json`), name);
    documents.set(name, opened);
    opened.catch(() => documents.delete(name));
    return opened;
  }

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const path = request.url?.split('?')[0] ?? '';
    if (!path.startsWith('/api/')) return false;
    try {
      if (!isLocal(request)) throw new RequestError(403, 'Only for pages of this server.');
      // The name becomes the name of a file, so nothing else is allowed in it.
      const [, name, action] =
        /^\/api\/documents\/([a-z0-9-]{1,50})(?:\/(events|commands))?$/.exec(path) ?? [];
      if (name === undefined) throw new RequestError(404, 'There is nothing at this address.');
      if (request.method !== (action === 'commands' ? 'POST' : 'GET')) {
        throw new RequestError(405, 'This method is not possible here.');
      }
      const body = action === 'commands' ? await readEdit(request) : undefined;
      const document = await open(name);
      if (body) await edit(document, body, response);
      else if (action === 'events') follow(document, response);
      else answer(response, 200, document.content);
    } catch (error) {
      const status = error instanceof RequestError ? error.status : 500;
      if (status === 500) console.error(error);
      answer(response, status, {
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    return true;
  };
}

async function edit(document: SharedDocument, body: EditRequest, response: ServerResponse) {
  const { command, ...options } = body;
  const result = document.session.execute(command, options);
  // Only then may the client rely on it.
  await document.save();
  const isConflict = !result.ok && result.error.code === 'revision-conflict';
  answer(response, result.ok ? 200 : isConflict ? 409 : 422, result);
}

function follow(document: SharedDocument, response: ServerResponse): void {
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  const send = (type: string, data: unknown) =>
    response.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  // Nothing can come between these two, so no change is missing and none comes twice.
  send('document', document.content);
  const unsubscribe = document.session.subscribe((event) => {
    if (event.type === 'load') return;
    const { revision, origin, changes } = event;
    send('changes', { revision, origin, changes } satisfies ChangesMessage);
  });
  response.on('close', unsubscribe);
}

/**
 * Other web pages in the same browser can send requests to this computer too. They cannot hide their
 * origin, and a name that somebody has pointed to this computer shows in `Host`.
 */
function isLocal({ headers }: IncomingMessage): boolean {
  const { host = '', origin } = headers;
  return (
    LOCAL_NAMES.includes(host.replace(/:\d+$/, '')) &&
    (origin === undefined || origin === `http://${host}`)
  );
}

async function readEdit(request: IncomingMessage): Promise<EditRequest> {
  if (request.headers['content-type'] !== 'application/json') {
    throw new RequestError(415, 'The content type must be application/json.');
  }
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > MAX_REQUEST_SIZE) throw new RequestError(413, 'The request is too large.');
    parts.push(part);
  }
  let body: Partial<EditRequest> | null;
  try {
    body = JSON.parse(Buffer.concat(parts).toString('utf8')) as Partial<EditRequest> | null;
  } catch {
    throw new RequestError(400, 'The request is not valid JSON.');
  }
  const { command, expectedRevision, origin } = body ?? {};
  if (origin !== undefined && typeof origin !== 'string') {
    throw new RequestError(400, '"origin" must be a text.');
  }
  // The session checks the command itself.
  return {
    command: command as DocumentCommand,
    ...(expectedRevision !== undefined && { expectedRevision }),
    ...(origin !== undefined && { origin }),
  };
}

function answer(response: ServerResponse, status: number, content: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(content));
}

class RequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
