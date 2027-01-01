import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const root = fileURLToPath(new URL('../..', import.meta.url));
const host = '127.0.0.1';
const previewUrl = `http://${host}:4173`;
/** Another place to test, for example a container; see scripts/test-image.sh. */
const appUrl = process.env.APP_URL ?? previewUrl;
const fixtureUrl = `http://${host}:4174/tests/browser/fixture/index.html`;

const browsers = [
  ['chromium', 'Desktop Chrome'],
  ['firefox', 'Desktop Firefox'],
  ['webkit', 'Desktop Safari'],
] as const;

export default defineConfig({
  testDir: '.',
  outputDir: `${root}dist/test-results`,
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  // Every action takes well under a second, so a stuck one should fail soon.
  use: { actionTimeout: 5_000 },
  projects: browsers.flatMap(([browser, device]) => [
    {
      // The production build, which scripts/browser-tests.sh makes first.
      name: `app-${browser}`,
      testMatch: 'app*.spec.ts',
      use: { ...devices[device], baseURL: appUrl },
    },
    {
      // Editors embedded in a bare page, served from the source files.
      name: `editor-${browser}`,
      testIgnore: 'app*.spec.ts',
      use: { ...devices[device], baseURL: fixtureUrl },
    },
  ]),
  webServer: [
    {
      command: `npm run preview -- --host ${host} --port 4173 --strictPort`,
      url: previewUrl,
      cwd: root,
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --host ${host} --port 4174 --strictPort`,
      url: fixtureUrl,
      cwd: root,
      reuseExistingServer: false,
    },
    {
      // The server edition for testing, with documents that are thrown away.
      command: 'npm run dev:server -- --port 4175 --data dist/server-test-data',
      url: `http://${host}:4175/examples/server/index.html`,
      cwd: root,
      reuseExistingServer: false,
    },
  ],
});
