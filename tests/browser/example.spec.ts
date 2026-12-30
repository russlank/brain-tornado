import { expect, test } from '@playwright/test';

test('the embedding example has two independent editors', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/examples/embedding/index.html');
  const goals = page.getByRole('region', { name: 'Goals' });
  const risks = page.getByRole('region', { name: 'Risks' });
  await expect(goals.getByRole('treeitem')).toHaveCount(3);
  const untouched = await risks.locator('pre').textContent();

  await goals.getByRole('treeitem', { name: 'First idea' }).click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Detail');
  await page.keyboard.press('Enter');
  await expect(goals.locator('pre')).toHaveText(
    '# Goals of the project\n\n- First idea\n  - Detail\n- Second idea\n',
  );
  expect(await risks.locator('pre').textContent()).toBe(untouched);

  await goals.getByRole('button', { name: 'Remove editor' }).click();
  await expect(goals).toHaveCount(0);
  await risks.getByRole('button', { name: 'Undo' }).click();
  await expect(risks.getByRole('treeitem')).toHaveCount(2);
  expect(problems).toEqual([]);
});
