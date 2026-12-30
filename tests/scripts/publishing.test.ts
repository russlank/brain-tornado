import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'publishing-'));
});
afterEach(() => rmSync(folder, { recursive: true }));

function run(script: string, ...args: string[]) {
  const { status, stderr } = spawnSync(process.execPath, [resolve('scripts', script), ...args], {
    cwd: folder,
    encoding: 'utf8',
  });
  return { ok: status === 0, stderr };
}

describe('image tags', () => {
  test.each([
    ['v1.2.3', '', ['1.2.3', '1.2', '1', 'latest']],
    ['v1.2.3-rc.1', '', ['1.2.3-rc.1']],
    ['', 'main', ['dev']],
    ['', 'feature/New Map/2', ['feature-new-map-2']],
    ['', 'fix/--a.', ['fix-a']],
  ])('of tag "%s" and branch "%s"', (tag, branch, expected) => {
    expect(run('image-tags.ts', tag, branch).ok).toBe(true);
    const tags = readFileSync(join(folder, 'dist/image-tags'), 'utf8').trim().split('\n');
    expect(tags).toEqual(expected);
  });

  test.each([
    ['1.2.3', ''],
    ['v1.2', ''],
    ['', 'other'],
    ['', 'feature/--'],
    ['', ''],
  ])('do not exist for tag "%s" and branch "%s"', (tag, branch) => {
    expect(run('image-tags.ts', tag, branch).ok).toBe(false);
  });
});

describe('a release', () => {
  const overlay = readFileSync('deploy/kubernetes/overlays/example/kustomization.yaml', 'utf8');
  const version = /newTag: (\S+)/.exec(overlay)?.[1] ?? '';
  const setVersion = (version: string) =>
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ version }));

  beforeEach(() => cpSync('deploy', join(folder, 'deploy'), { recursive: true }));

  test('has one version in all deployment files', () => {
    setVersion(version);
    expect(run('check-release.ts', `v${version}`)).toMatchObject({ ok: true });
  });

  test('is refused when the tag is not the version', () => {
    setVersion(version);
    expect(run('check-release.ts', 'v9.9.9').stderr).toContain('does not match version');
  });

  test('is refused when a deployment file names another version', () => {
    setVersion('9.9.9');
    expect(run('check-release.ts', 'v9.9.9').stderr).toContain(`but has: ${version}`);
  });

  test('may be a preview, which the deployment files do not name', () => {
    setVersion('9.9.9-rc.1');
    expect(run('check-release.ts', 'v9.9.9-rc.1').ok).toBe(true);
  });
});
