// Keeps the files of one version, so that the application also starts without a connection. The page
// decides when a newer version is used; see src/app/updates.ts.

// Makes this file a module, so that `self` can have its exact type.
export {};
declare const self: ServiceWorkerGlobalScope;

// Both are filled in by scripts/web-app.ts when the application is built.
const BUILD_ID = '__BUILD_ID__';
const FILES = '__FILES__'.split(' ');

/** Another installation may be in another folder of the same server. */
const OWN_CACHES = `brain-tornado ${self.registration.scope} `;
const CACHE = OWN_CACHES + BUILD_ID;
const ADDRESSES = new Set(FILES.map(addressOf));

self.addEventListener('install', (event) => {
  event.waitUntil(store().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOldVersions().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  const address = url.replace(/#.*/, '').replace(/\/index\.html$/, '/');
  // Everything else, such as the question for the newest version, goes to the server.
  if (method === 'GET' && ADDRESSES.has(address)) event.respondWith(answer(address));
});

/** All files or none: a version that is incomplete is never used. */
async function store(): Promise<void> {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [...ADDRESSES].map(async (address) => {
      const response = await fetch(address, { cache: 'no-cache' });
      // A redirection usually leads to a login page.
      if (!response.ok || response.redirected) throw new Error(`Not available: ${address}`);
      await cache.put(address, response);
    }),
  );
}

async function removeOldVersions(): Promise<void> {
  const names = await caches.keys();
  const old = names.filter((name) => name.startsWith(OWN_CACHES) && name !== CACHE);
  await Promise.all(old.map((name) => caches.delete(name)));
}

async function answer(address: string): Promise<Response> {
  const cache = await caches.open(CACHE);
  return (await cache.match(address)) ?? fetch(address);
}

function addressOf(file: string): string {
  return new URL(file, self.location.href).href;
}
