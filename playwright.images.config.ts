import { defineConfig, devices } from '@playwright/test';
import config from './playwright.config.ts';

/** Makes the pictures in docs/images from the real application, in one browser. */
export default defineConfig({
  ...config,
  testDir: 'tests/images',
  reporter: 'line',
  projects: [
    {
      name: 'images',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:4173',
        viewport: { width: 1100, height: 640 },
        deviceScaleFactor: 2,
      },
    },
  ],
});
