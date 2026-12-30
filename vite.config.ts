import { defineConfig } from 'vite';
import packageJson from './package.json' with { type: 'json' };

export default defineConfig({
  // Relative asset URLs: the build works from any path on a static host.
  base: './',
  // The licenses of bundled packages require their text to be delivered along.
  build: { license: { fileName: 'licenses.md' } },
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
});
