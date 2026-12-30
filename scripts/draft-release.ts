// Creates a draft release on GitHub with the files in dist/release/ and the notes from CHANGELOG.md. Only
// people with write access see a draft; one of them has to publish it.
// Usage: GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/name node scripts/draft-release.ts <tag> <commit>
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const FILES = 'dist/release';

interface Release {
  readonly tag_name: string;
  readonly html_url: string;
  readonly upload_url: string;
}

const [tag, commit] = process.argv.slice(2);
if (!tag || !commit) throw new Error('Usage: draft-release.ts <tag> <commit>');
const token = required('GITHUB_TOKEN');
const api = process.env['GITHUB_API_URL'] ?? 'https://api.github.com';
const repository = required('GITHUB_REPOSITORY');
const releases = `${api}/repos/${repository}/releases`;

const notes = withFullLinks(
  notesOf(await readFile('CHANGELOG.md', 'utf8'), tag.replace(/^v/, '')),
  `https://github.com/${repository}/blob/${tag}/`,
);
const files = await readdir(FILES);
if (files.length === 0) throw new Error(`There are no files in ${FILES}/.`);

const existing = await request<Release[]>(`${releases}?per_page=100`);
const same = existing.find((release) => release.tag_name === tag);
if (same) {
  throw new Error(`${tag} already has a release: ${same.html_url}. Delete it to run this again.`);
}

const draft = await request<Release>(releases, 'application/json', {
  tag_name: tag,
  target_commitish: commit,
  name: `BrainTornado ${tag.replace(/^v/, '')}`,
  body: notes,
  draft: true,
  prerelease: tag.includes('-'),
});
for (const file of files) {
  const url = draft.upload_url.replace(/\{.*$/, `?name=${encodeURIComponent(file)}`);
  await request(url, 'application/octet-stream', await readFile(join(FILES, file)));
}
console.log(`Draft with ${files.length} files: ${draft.html_url}`);

/** The part of the changelog about one version, without its heading. */
function notesOf(changelog: string, version: string): string {
  const section = changelog
    .split(/^## /m)
    .find((text) => text.startsWith(`[${version}]`))
    ?.replace(/^.*\n/, '')
    .trim();
  if (!section) throw new Error(`CHANGELOG.md has no section for ${version}.`);
  return section;
}

/** Links to files of the repository do not work on the page of a release, so they get their address. */
function withFullLinks(text: string, base: string): string {
  return text.replace(/\]\((?![a-z]+:|#)/g, `](${base}`);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

/** Sends a POST request when there is a body, otherwise GET. */
async function request<T>(url: string, contentType?: string, body?: Buffer | object): Promise<T> {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      ...(contentType ? { 'Content-Type': contentType } : {}),
    },
    ...(body ? { body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for ${url}: ${await response.text()}`);
  }
  return (await response.json()) as T;
}
