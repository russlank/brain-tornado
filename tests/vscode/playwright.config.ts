import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

/** See scripts/test-vscode.sh. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: fileURLToPath(new URL('../../dist/test-results', import.meta.url)),
  forbidOnly: Boolean(process.env.CI),
  reporter: 'line',
  // Each test starts a VS Code of its own.
  workers: 3,
  fullyParallel: true,
  timeout: 60_000,
  use: { screenshot: 'only-on-failure' },
  expect: { timeout: 15_000 },
});
