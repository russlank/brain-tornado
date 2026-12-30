import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // No DOM environment: tests of headless code must not need one.
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
