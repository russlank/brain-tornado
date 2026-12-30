// Writes the tags of the container image to dist/image-tags, one on each line:
//   Git tag v1.2.3       1.2.3, 1.2, 1, latest
//   Git tag v1.2.3-rc.1  1.2.3-rc.1 only
//   branch main          dev
//   branch feature/name  feature-name, and the same for fix/
// Usage: node scripts/image-tags.ts <Git tag or ''> <branch>
import { mkdir, writeFile } from 'node:fs/promises';

const [tag = '', branch = ''] = process.argv.slice(2);
const tags = tag ? tagsOfRelease(tag) : [tagOfBranch(branch)];
await mkdir('dist', { recursive: true });
await writeFile('dist/image-tags', `${tags.join('\n')}\n`);
console.log(tags.join('\n'));

function tagsOfRelease(tag: string): string[] {
  const [, version, major, minor, preview] = /^v((\d+)\.(\d+)\.\d+(-[\w.-]+)?)$/.exec(tag) ?? [];
  if (!version) throw new Error(`"${tag}" is not a version such as v1.2.3.`);
  return preview ? [version] : [version, `${major}.${minor}`, `${major}`, 'latest'];
}

function tagOfBranch(branch: string): string {
  if (branch === 'main') return 'dev';
  const [, kind, rest = ''] = /^(feature|fix)\/(.+)$/.exec(branch) ?? [];
  const name = rest
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, 100)
    .replace(/[-.]+$/, '');
  if (!kind || !name) throw new Error(`There are no images for the branch "${branch}".`);
  return `${kind}-${name}`;
}
