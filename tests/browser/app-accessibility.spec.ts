import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { startWithSample } from './sample.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const diagram = (page: Page) => page.getByRole('tree');

/** Rules of WCAG 2.2, levels A and AA, that can be checked automatically. */
async function expectNoViolations(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const found = violations.map(({ id, nodes }) => [id, ...nodes.map(({ html }) => html)]);
  expect(found, state).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in ${colorScheme} colors`, () => {
    test.use({ colorScheme });

    test('every state of the page passes the automatic rules', async ({ page }) => {
      // The rules are checked many times, which takes long on a slow machine.
      test.slow();
      await page.goto('/');
      await expectNoViolations(page, 'start');
      await startWithSample(page);
      await expectNoViolations(page, 'sample');
      await button(page, 'Auto-save').click();
      await expectNoViolations(page, 'auto-save');
      await page.keyboard.press('Escape');
      await page.evaluate(() => {
        document.querySelector('#update-status')?.append('Version 9.9.9 is ready.');
        document.querySelector('#drop-hint')?.removeAttribute('hidden');
      });
      await expectNoViolations(page, 'notice of a new version, and hint for a dragged file');
      await page.evaluate(() => {
        document.querySelector('#update-status')?.replaceChildren();
        document.querySelector('#drop-hint')?.setAttribute('hidden', '');
      });
      await button(page, 'Export').click();
      await expectNoViolations(page, 'export menu');
      await page.keyboard.press('Escape');
      await button(page, 'Add child').click();
      await expectNoViolations(page, 'title field');
      await page.getByRole('textbox', { name: 'Title' }).fill('x'.repeat(10_001));
      await page.keyboard.press('Enter');
      await expect(page.locator('#status')).not.toBeEmpty();
      await expectNoViolations(page, 'message');
      await page.getByRole('textbox', { name: 'Title' }).fill('Idea');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Control+f');
      await page.getByRole('combobox', { name: 'Find ideas' }).fill('a');
      await page.getByRole('combobox', { name: 'Find ideas' }).press('Enter');
      await button(page, 'Show notes').click();
      await page.getByRole('textbox', { name: 'Notes' }).fill('Text');
      for (let i = 0; i < 5; i += 1) await button(page, 'Zoom in').click();
      // Away and back, so that the idea with the notes is in view again.
      await page.keyboard.press('F3');
      await page.keyboard.press('Shift+F3');
      await page.locator('.bt-notes').hover();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await expectNoViolations(page, 'find bar, notes, preview and map');
      await button(page, 'Document details').click();
      await expectNoViolations(page, 'details');
      await page.keyboard.press('Escape');
      await button(page, 'Help').click();
      await expectNoViolations(page, 'help');
      await page.keyboard.press('Escape');
      await button(page, 'New').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoViolations(page, 'dialog');
    });

    test('the diagram has enough contrast', async ({ page }) => {
      await startWithSample(page);
      const ratios = await page.evaluate(() => {
        const svg = document.querySelector('.bt-diagram');
        const canvas = document.createElement('canvas').getContext('2d', {
          willReadFrequently: true,
        });
        if (!svg || !canvas) throw new Error('Nothing to measure.');
        const probe = svg.appendChild(document.createElement('div'));
        const luminance = (color: string) => {
          probe.style.color = color;
          canvas.fillStyle = getComputedStyle(probe).color;
          canvas.fillRect(0, 0, 1, 1);
          const [r = 0, g = 0, b = 0] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => {
            const part = value / 255;
            return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrast = (a: string, b: string) => {
          const [dark = 0, light = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
          return (light + 0.05) / (dark + 0.05);
        };
        const page = getComputedStyle(document.documentElement).backgroundColor;
        const shapes = ['root', 'focus', 'error', ...[0, 1, 2, 3, 4, 5].map((i) => `branch-${i}`)];
        return {
          text: [
            contrast('var(--bt-text)', 'var(--bt-surface)'),
            contrast('var(--bt-root-text)', 'var(--bt-root)'),
            ...[0, 1, 2, 3, 4, 5].map((i) => {
              const color = `var(--bt-branch-${i})`;
              // The label of a tag.
              return contrast(color, `color-mix(in srgb, ${color} 9%, var(--bt-surface))`);
            }),
          ],
          shapes: shapes.map((name) => contrast(`var(--bt-${name})`, page)),
        };
      });
      expect(Math.min(...ratios.text)).toBeGreaterThanOrEqual(4.5);
      expect(Math.min(...ratios.shapes)).toBeGreaterThanOrEqual(3);
    });
  });
}

test('the focus is always visible', async ({ page }) => {
  await startWithSample(page);
  await expect(diagram(page)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const focusOutline = () =>
    page.evaluate(() => {
      const { outlineStyle, outlineWidth } = getComputedStyle(document.activeElement as Element);
      return outlineStyle === 'none' ? 0 : parseFloat(outlineWidth);
    });
  expect(await focusOutline()).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  // Each toolbar is one stop, and arrow keys go through its buttons.
  const steps = [
    ['Shift+Tab', 'New'],
    ['ArrowRight', 'Open'],
    ['End', 'Help'],
    ['ArrowRight', 'New'],
    ['Shift+F6', 'Zoom out'],
    ['ArrowLeft', 'Document details'],
  ] as const;
  for (const [key, name] of steps) {
    await page.keyboard.press(key);
    await expect(page.locator(':focus')).toHaveAccessibleName(name);
    expect(await focusOutline(), name).toBeGreaterThan(0);
  }
});

test('the focus returns to where it was', async ({ page }) => {
  await startWithSample(page);
  await button(page, 'Add child').click();
  await page.keyboard.type('Idea');
  await page.keyboard.press('Enter');
  await expect(diagram(page)).toBeFocused();

  await button(page, 'New').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Discard changes')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'New')).toBeFocused();

  await button(page, 'Export').focus();
  await page.keyboard.press('Enter');
  await button(page, 'Markdown').focus();
  await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  await expect(button(page, 'Export')).toBeFocused();
});

test('works at a width of 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await startWithSample(page);
  await expectNoViolations(page, 'narrow');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
  const { height } = (await diagram(page).boundingBox()) ?? { height: 0 };
  expect(height).toBeGreaterThan(200);
  for (const control of await page.locator('header button:visible, footer button:visible').all()) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  await button(page, 'Menu').click();
  await expectNoViolations(page, 'menu');
  await page.keyboard.press('Escape');
  await page.keyboard.press('F1');
  const help = page.locator('#help');
  expect(await help.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  const report = help.getByRole('link', { name: 'Report a problem' });
  await report.scrollIntoViewIfNeeded();
  await expect(report).toBeInViewport({ ratio: 1 });
});
