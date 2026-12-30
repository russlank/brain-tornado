import { defineConfig, devices } from '@playwright/test';

const host = '127.0.0.1';
const appUrl = `http://${host}:4173`;
const fixtureUrl = `http://${host}:4174/tests/browser/fixture/index.html`;

const browsers = [
  ['chromium', 'Desktop Chrome'],
  ['firefox', 'Desktop Firefox'],
  ['webkit', 'Desktop Safari'],
] as const;

export default defineConfig({
  testDir: 'tests/browser',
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
      url: appUrl,
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --host ${host} --port 4174 --strictPort`,
      url: fixtureUrl,
      reuseExistingServer: false,
    },
  ],
});
