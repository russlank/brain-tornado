// A server edition for trying things out, on this computer only. It is not part of the application,
// its container image or the package. Start it with `npm run dev:server`.
import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { createServer as createVite } from 'vite';
import { createApi } from './api.ts';

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '5180' },
    data: { type: 'string', default: 'examples/server/data' },
  },
});

const api = createApi(values.data);
const server = createServer((request, response) => {
  void api(request, response).then((isAnswered) => {
    if (isAnswered) return;
    if (request.url === '/') {
      response.writeHead(302, { Location: '/examples/server/index.html' }).end();
      return;
    }
    vite.middlewares(request, response);
  });
});
// Delivers the page from the source files. Unlike `npm run dev`, it does not reload pages by itself:
// that also happens when a server comes back, and edits that wait for it would be lost.
const vite = await createVite({
  appType: 'mpa',
  server: { middlewareMode: true, hmr: false, ws: false },
});

// Never another address: whoever reaches this server can read and change everything.
server.listen(Number(values.port), '127.0.0.1', () => {
  console.log(`Server edition for testing: http://localhost:${values.port}`);
  console.log(`Documents are kept in ${values.data}. Ctrl+C stops it.`);
});
server.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
