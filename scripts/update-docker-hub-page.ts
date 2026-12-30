// Replaces the page of the image on Docker Hub with deploy/dockerhub/README.md.
// Usage: DOCKERHUB_USERNAME=... DOCKERHUB_TOKEN=... node scripts/update-docker-hub-page.ts <Git tag>
// The token needs the scope "Read, Write, Delete".
import { readFile } from 'node:fs/promises';

const api = process.env['DOCKERHUB_API_URL'] ?? 'https://hub.docker.com/v2';
const REPOSITORY = 'russlank/brain-tornado';
/** What Docker Hub accepts. */
const MAX_LENGTH = 25_000;

const [tag] = process.argv.slice(2);
if (!tag) throw new Error('Usage: update-docker-hub-page.ts <Git tag>');
if (tag.includes('-')) {
  console.log(`${tag} is a preview, so the page stays as it is.`);
  process.exit();
}

const page = await readFile('deploy/dockerhub/README.md', 'utf8');
if (page.length > MAX_LENGTH) throw new Error(`The page is longer than ${MAX_LENGTH} characters.`);
const login = { identifier: required('DOCKERHUB_USERNAME'), secret: required('DOCKERHUB_TOKEN') };
const { access_token: token } = await send<{ access_token: string }>('POST', '/auth/token', login);
await send('PATCH', `/repositories/${REPOSITORY}/`, { full_description: page }, token);
console.log(`The page of ${REPOSITORY} is up to date.`);

async function send<T>(method: string, path: string, body: object, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const response = await fetch(api + path, { method, headers, body: JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${method} ${path}: ${response.status} ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as T;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}
