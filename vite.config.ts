import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import packageJson from './package.json' with { type: 'json' };

/** The examples import the package by its name; here that means the source files. */
const source = fileURLToPath(new URL('./src/index.ts', import.meta.url));

export default defineConfig({
  // Relative asset URLs: the build works from any path on a static host.
  base: './',
  // The licenses of bundled packages require their text to be delivered along.
  build: { license: { fileName: 'licenses.md' } },
  resolve: { alias: { 'brain-tornado': source } },
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
});
