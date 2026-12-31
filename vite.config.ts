import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import packageJson from './package.json' with { type: 'json' };
import { webApp } from './scripts/web-app.ts';

/** The examples import the package by its name; here that means the source files. */
const source = fileURLToPath(new URL('./src/index.ts', import.meta.url));

/** The pipeline and the container build tell the commit; elsewhere Git knows it, if there is one. */
function findCommit(): string {
  if (process.env['CI_COMMIT_SHA'] !== undefined) return process.env['CI_COMMIT_SHA'];
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    return '';
  }
}

const release = { version: packageJson.version, commit: findCommit() };

export default defineConfig({
  plugins: [webApp(release)],
  // Relative asset URLs: the build works from any path on a static host.
  base: './',
  // The licenses of bundled packages require their text to be delivered along.
  build: { outDir: 'dist/app', license: { fileName: 'licenses.md' } },
  resolve: { alias: { 'brain-tornado': source } },
  test: {
    // No DOM environment: tests of headless code must not need one.
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  define: {
    __APP_VERSION__: JSON.stringify(release.version),
    __APP_COMMIT__: JSON.stringify(release.commit),
  },
});
