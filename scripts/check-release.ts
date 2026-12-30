// Checks before anything is published that a tag, the version in package.json and the versions named
// in the deployment files belong together.
// Usage: node scripts/check-release.ts <tag>
import { readFile } from 'node:fs/promises';

/** Each of these files names the image with the version that a reader should install. */
const DEPLOYMENT_FILES = [
  'deploy/compose/.env.example',
  'deploy/compose/compose.yaml',
  'deploy/dockerhub/README.md',
  'deploy/kubernetes/overlays/example/kustomization.yaml',
];

/** Three numbers, but not the start of an address such as 127.0.0.1. */
const VERSIONS = /(?<![\d.])\d+\.\d+\.\d+(?!\.?\d)/g;

const [tag] = process.argv.slice(2);
if (!tag) throw new Error('Usage: check-release.ts <tag>');
const { version } = JSON.parse(await readFile('package.json', 'utf8')) as { version: string };
if (tag !== `v${version}`) {
  throw new Error(`The tag ${tag} does not match version ${version} in package.json.`);
}
// The examples always name the latest full release, so a preview does not appear in them.
if (!version.includes('-')) {
  for (const file of DEPLOYMENT_FILES) {
    const named = (await readFile(file, 'utf8')).match(VERSIONS) ?? [];
    const others = named.filter((name) => name !== version);
    if (named.length === 0 || others.length > 0) {
      throw new Error(`${file} should name ${version}, but has: ${others.join(', ') || 'none'}.`);
    }
  }
}
console.log(`${tag} matches package.json and the deployment files.`);
