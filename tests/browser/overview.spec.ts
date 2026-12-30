import { expect, test, type Page } from '@playwright/test';
import { camera, centerOf, drawn, node, open, outline, selected, tree } from './diagram.ts';

const map = (page: Page) => page.locator('.bt-map');
const preview = (page: Page) => page.getByRole('tooltip');

/** Opens the sample with a map, zoomed so far that only a part is visible. */
async function openWithMap(page: Page) {
  await open(page);
  await page.evaluate(async () => {
    window.editor.setMapShown(true);
    await window.fixture.drawn();
  });
}

async function zoomTo(page: Page, scale: number) {
  await page.evaluate(async (scale) => {
    window.editor.view.setCamera({ x: 0, y: 0, scale });
    await window.fixture.drawn();
  }, scale);
}

test('the map appears only while something is out of view', async ({ page }) => {
  await openWithMap(page);
  await expect(map(page)).toBeHidden();
  await zoomTo(page, 3);
  await expect(map(page)).toBeVisible();
  await page.evaluate(() => window.editor.fitToView());
  await expect(map(page)).toBeHidden();
  await zoomTo(page, 3);
  await page.evaluate(() => window.editor.setMapShown(false));
  await expect(map(page)).toHaveCount(0);
});

test('a click on the map goes to that place and keeps the focus', async ({ page }) => {
  await openWithMap(page);
  await zoomTo(page, 3);
  await page.locator('#one .bt-diagram').focus();
  const box = await map(page).boundingBox();
  if (!box) throw new Error('No map');
  // The root is at the left of the diagram, in the middle of its height.
  const root = await map(page).locator('.bt-root').boundingBox();
  if (!root) throw new Error('No root');
  await page.mouse.click(root.x + root.width / 2, root.y + root.height / 2);
  await drawn(page);
  const view = await page.locator('#one').boundingBox();
  const center = await centerOf(node(page, 'root'));
  if (!view) throw new Error('No view');
  // One pixel of the map stands for many in the diagram.
  expect(Math.abs(center.x - (view.x + view.width / 2))).toBeLessThan(60);
  expect(Math.abs(center.y - (view.y + view.height / 2))).toBeLessThan(60);
  await expect(page.locator('#one .bt-diagram')).toBeFocused();
});

test('the frame follows the view, and the picture is not drawn again', async ({ page }) => {
  await openWithMap(page);
  await zoomTo(page, 3);
  const changes = await page.evaluate(async () => {
    const element = document.querySelector('.bt-map') as Element;
    const changed: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const { target } of records) changed.push((target as Element).nodeName);
    });
    observer.observe(element, { subtree: true, attributes: true, childList: true });
    window.editor.view.setCamera({ x: -50, y: 20, scale: 3 });
    await window.fixture.drawn();
    observer.disconnect();
    return [...new Set(changed)];
  });
  expect(changes).toEqual(['DIV']);
});

test('the map shows a change of the document', async ({ page }) => {
  await openWithMap(page);
  await zoomTo(page, 3);
  const shape = () => map(page).locator('.bt-branch-2').getAttribute('d');
  const before = await shape();
  await page.evaluate(async () => {
    const node = { title: 'New' };
    window.session.execute({ type: 'add-child', parentId: 'c', node });
    await window.fixture.drawn();
  });
  expect(await shape()).not.toBe(before);
});

test('notes appear while the pointer rests on the mark', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const changes = { notes: 'First line\n<b>second</b>' };
    window.session.execute({ type: 'update-node', nodeId: 'a', changes });
    await window.fixture.drawn();
  });
  await expect(node(page, 'a')).toHaveAttribute('aria-description', 'Has notes');
  await node(page, 'a').locator('.bt-notes').hover();
  await expect(preview(page)).toHaveText('First line\n<b>second</b>');
  await expect(preview(page).locator('b')).toHaveCount(0);
  // The pointer may go into the preview, for example to scroll it.
  await preview(page).hover();
  await expect(preview(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
  // Without a host that shows notes, the mark selects the idea like the rest of it.
  await node(page, 'a').locator('.bt-notes').click();
  expect(await selected(page)).toEqual(['a']);
});

test('branches move out and in with the keyboard', async ({ page }) => {
  await open(page, tree({ root: ['a', 'b'], a: ['a1', 'a2'], a2: ['x'] }));
  await node(page, 'a2').click();
  await page.keyboard.press('Alt+ArrowLeft');
  expect(await outline(page)).toBe('root(a(a1) a2(x) b)');
  // The first level is the outermost, and the browser must not go back instead.
  await page.keyboard.press('Alt+ArrowLeft');
  expect(await outline(page)).toBe('root(a(a1) a2(x) b)');
  await page.keyboard.press('Alt+ArrowRight');
  expect(await outline(page)).toBe('root(a(a1 a2(x)) b)');
  await page.keyboard.press('Alt+ArrowRight');
  expect(await outline(page)).toBe('root(a(a1(a2(x))) b)');
  expect(await selected(page)).toEqual(['a2']);
  await page.keyboard.press('Control+z');
  expect(await outline(page)).toBe('root(a(a1 a2(x)) b)');
});

test('several siblings move together, and mixed levels do not', async ({ page }) => {
  await open(page, tree({ root: ['a', 'b'], a: ['a1', 'a2', 'a3'] }));
  await page.evaluate(() => window.editor.view.select('a2', 'a3'));
  await page.locator('#one .bt-diagram').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  expect(await outline(page)).toBe('root(a(a1) a2 a3 b)');
  await page.evaluate(() => window.editor.view.select('a1', 'b'));
  expect(await page.evaluate(() => window.editor.canRun('move-out'))).toBe(false);
});

test('pans and zooms with the keyboard', async ({ page }) => {
  await open(page);
  await page.locator('#one .bt-diagram').focus();
  const start = await camera(page);
  await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('Control+ArrowDown');
  expect(await camera(page)).toEqual({ ...start, x: start.x - 80, y: start.y - 80 });
  await page.keyboard.press('+');
  expect((await camera(page)).scale).toBeCloseTo(start.scale * 1.25);
  await page.keyboard.press('-');
  expect((await camera(page)).scale).toBeCloseTo(start.scale);
  await page.keyboard.press('0');
  await drawn(page);
  expect(await camera(page)).toEqual(start);
});
