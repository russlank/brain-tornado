import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import packageJson from './package.json' with { type: 'json' };

/** The examples import the package by its name; here that means the source files. */
const source = fileURLToPath(new URL('./src/index.ts', import.meta.url));

export default defineConfig({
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
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
});
