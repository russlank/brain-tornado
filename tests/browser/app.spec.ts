import { expect, test } from '@playwright/test';

test('the built application starts without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'BrainTornado' })).toBeVisible();
  await expect(page.getByText(/^Version \d+\.\d+\.\d+, document schema 1$/)).toBeVisible();
  expect(errors).toEqual([]);
});
