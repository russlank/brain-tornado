import { defineConfig } from '@playwright/test';
import config from './playwright.config.ts';

/** Performance is measured apart from the tests: one browser at a time. */
export default defineConfig({
  ...config,
  testDir: 'tests/measure',
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  projects: (config.projects ?? [])
    .filter(({ name }) => name?.startsWith('editor-'))
    .map((project) => ({ ...project, testIgnore: [] })),
});
