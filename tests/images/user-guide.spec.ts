import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { boxOf, IMAGES, node } from './helpers.ts';
import { startWithSample } from '../browser/sample.ts';

/** The pictures of docs/user-guide.md. Times in them are fixed, so that only real changes show. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2027-01-15T10:30:00');
  await startWithSample(page);
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The part of the page around an element. */
async function clipAround(page: Page, selector: string, margin: number) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not visible.`);
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const x = Math.max(0, box.x - margin);
  const y = Math.max(0, box.y - margin);
  const width = Math.min(view.width, box.x + box.width + margin) - x;
  const height = Math.min(view.height, box.y + box.height + margin) - y;
  return { x, y, width, height };
}

/** Puts a number beside each area of the window, as the list below the picture has them. */
async function addNumbers(page: Page, places: readonly (readonly [x: number, y: number])[]) {
  await page.evaluate((all) => {
    for (const [index, [x, y]] of all.entries()) {
      const badge = document.createElement('div');
      badge.textContent = String(index + 1);
      badge.style.cssText = `position: fixed; left: ${x - 13}px; top: ${y - 13}px; width: 26px;
        height: 26px; border-radius: 50%; background: #c2255c; color: #fff; z-index: 9;
        font: 600 15px/26px system-ui, sans-serif; text-align: center;`;
      document.body.append(badge);
    }
  }, places);
}

/** Writes the name of every button of a bar beside it. The names are those of the real buttons. */
async function addNames(page: Page, bar: string, side: 'above' | 'below') {
  await page.evaluate(
    ([selector, where]) => {
      document.querySelector('#workspace')?.setAttribute('style', 'visibility: hidden');
      for (const element of document.querySelectorAll(`${selector} button`)) {
        const { left, width, top, bottom } = element.getBoundingClientRect();
        const name = document.createElement('div');
        name.textContent = element.getAttribute('aria-label');
        const middle = left + width / 2;
        // Below, a name starts at its button. Above, it ends there, because the bar is at the right.
        const place =
          where === 'below'
            ? `left: ${middle - 8}px; top: ${bottom + 8}px; transform-origin: 8px 10px;`
            : `right: ${innerWidth - middle - 8}px; top: ${top - 30}px;
               transform-origin: calc(100% - 8px) 10px;`;
        name.style.cssText = `position: fixed; ${place} transform: rotate(50deg); z-index: 9;
          white-space: nowrap; font: 13px/20px system-ui, sans-serif;`;
        document.body.append(name);
      }
    },
    [bar, side] as const,
  );
}

test('window', async ({ page }) => {
  await node(page, 'Herbs').click();
  await addNumbers(page, [
    [890, 20],
    [40, 75],
    [942, 20],
    [262, 624],
    [775, 624],
  ]);
  await page.screenshot({ path: `${IMAGES}/window.png` });
});

test('names of the buttons', async ({ page }) => {
  await addNames(page, '#toolbar', 'below');
  const top = { x: 0, y: 0, width: 1100, height: 125 };
  await page.screenshot({ path: `${IMAGES}/toolbar.png`, clip: top });
  await startWithSample(page);
  await addNames(page, '#view-bar', 'above');
  const bottom = { x: 640, y: 505, width: 460, height: 135 };
  await page.screenshot({ path: `${IMAGES}/view-bar.png`, clip: bottom });
});

test('first tree', async ({ page }) => {
  const screenshotOfTree = async (name: string) => {
    // The view follows an action in the next frame, and the place of the root is only right then.
    await page.evaluate(() => new Promise((done) => setTimeout(done, 200)));
    const { x, y } = await boxOf(page, 'Summer party');
    const clip = { x: x - 20, y: y - 45, width: 480, height: 130 };
    await page.screenshot({ path: `${IMAGES}/${name}.png`, clip });
  };
  await page.goto('/');
  await page.keyboard.press('F2');
  await page.keyboard.type('Summer party');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Food');
  await screenshotOfTree('first-idea');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Music');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Ask who brings what');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('treeitem')).toHaveCount(4);
  await page.keyboard.press('0');
  await screenshotOfTree('first-tree');
});

test('several selected ideas', async ({ page }) => {
  await node(page, 'Tomatoes').click();
  await node(page, 'Pumpkins').click({ modifiers: ['Control'] });
  await node(page, 'Herbs').click({ modifiers: ['Control'] });
  const { x, y } = await boxOf(page, 'What to grow');
  const clip = { x: x - 20, y: y - 100, width: 400, height: 190 };
  await page.screenshot({ path: `${IMAGES}/selection.png`, clip });
});

test('references', async ({ page }) => {
  const { x, y } = await boxOf(page, 'What to grow');
  await node(page, 'Herbs').click();
  await page.keyboard.press('r');
  await node(page, 'Small yearly fee').hover();
  await page.evaluate(() => new Promise((done) => setTimeout(done, 200)));
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowDown');
  await page.screenshot({ path: `${IMAGES}/new-reference.png` });
  await node(page, 'Small yearly fee').click();
  await expect(page.locator('.bt-reference.bt-selected')).toHaveCount(1);
  const clip = { x: x - 20, y: y - 90, width: 460, height: 290 };
  await page.screenshot({ path: `${IMAGES}/reference.png`, clip });
  await page.keyboard.press('F2');
  await page.keyboard.type('paid from');
  await page.keyboard.press('Enter');
  await expect(page.locator('.bt-reference.bt-selected text')).toHaveText('paid from');
  await page.screenshot({ path: `${IMAGES}/reference-label.png`, clip });
});

test('notes', async ({ page }) => {
  await node(page, 'Vegetables').click();
  await page.keyboard.press('Shift+F2');
  await page.keyboard.type(
    'Start with what is easy to grow.\n\n- Tomatoes need the sunny side\n- Pumpkins need room',
  );
  await page.screenshot({ path: `${IMAGES}/notes.png` });
  await button(page, 'Close notes').click();
  await node(page, 'Vegetables').locator('.bt-notes').hover();
  await expect(page.locator('.bt-notes-preview')).toBeVisible();
  const { x, y } = await boxOf(page, 'Vegetables');
  const clip = { x: x - 130, y: y - 60, width: 460, height: 190 };
  await page.screenshot({ path: `${IMAGES}/notes-preview.png`, clip });
});

test('find', async ({ page }) => {
  await page.keyboard.press('Control+f');
  await page.keyboard.type('plan');
  await page.keyboard.press('Enter');
  const clip = { x: 500, y: 0, width: 600, height: 310 };
  await page.screenshot({ path: `${IMAGES}/find.png`, clip });
  await page.keyboard.press('Control+f');
  await page.keyboard.type('needs');
  await page.keyboard.press('Enter');
  await expect(page.locator('.bt-reference.bt-selected')).toBeVisible();
  await page.screenshot({ path: `${IMAGES}/find-label.png`, clip });
});

test('levels', async ({ page }) => {
  await node(page, 'Community garden').click();
  await page.keyboard.press('Shift+C');
  await page.keyboard.press('0');
  const root = await boxOf(page, 'Community garden');
  const clip = { x: root.x - 30, y: root.y - 130, width: 420, height: 300 };
  await page.screenshot({ path: `${IMAGES}/levels.png`, clip });
});

test('tags and filter', async ({ page }) => {
  const rename = async (from: string, to: string) => {
    await node(page, from).click();
    await page.keyboard.press('F2');
    await page.keyboard.type(to);
    await page.keyboard.press('Enter');
  };
  const writeNotes = async (title: string, notes: string) => {
    await node(page, title).click();
    await page.keyboard.press('Shift+F2');
    await page.keyboard.type(notes);
    await page.keyboard.press('Shift+F2');
  };
  await rename('Herbs', 'Herbs #food');
  await rename('Money', 'Money #urgent');
  await writeNotes('Vegetables', 'Start with what is easy to grow. #food #spring');
  await writeNotes('Evening meeting in March', 'Everyone brings something. #food');
  await page.keyboard.press('Home');
  await page.keyboard.press('0');
  const { x, y } = await boxOf(page, 'Vegetables');
  const clip = { x: x - 260, y: y - 70, width: 640, height: 300 };
  await page.screenshot({ path: `${IMAGES}/tags.png`, clip });

  await node(page, 'Vegetables').locator('.bt-tag-label').first().click();
  await expect(page.locator('#find-result')).toContainText('3 found');
  await page.keyboard.press('Control+f');
  await page.screenshot({ path: `${IMAGES}/filter.png` });
});

test('map', async ({ page }) => {
  await node(page, 'Vegetables').click();
  for (let step = 0; step < 4; step += 1) await page.keyboard.press('+');
  await expect(page.locator('.bt-map')).toBeVisible();
  await page.screenshot({ path: `${IMAGES}/map.png` });
});

test('export menu', async ({ page }) => {
  await page.keyboard.press('Control+e');
  const clip = { x: 0, y: 0, width: 560, height: 190 };
  await page.screenshot({ path: `${IMAGES}/export-menu.png`, clip });
});

test('auto-save', async ({ page }) => {
  await page.keyboard.press('Alt+a');
  await page.getByRole('combobox', { name: 'Save automatically' }).selectOption('Every 5 minutes');
  const clip = { x: 0, y: 0, width: 580, height: 190 };
  await page.screenshot({ path: `${IMAGES}/auto-save.png`, clip });
});

test('dragged file', async ({ page }) => {
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([], 'plan.braintornado'));
    dispatchEvent(new DragEvent('dragover', { dataTransfer, cancelable: true }));
  });
  await page.screenshot({ path: `${IMAGES}/drop-file.png` });
});

test('newer version', async ({ page }) => {
  await page.route('**/version.json?newest', (route) =>
    route.fulfill({ json: { version: '9.9.9', commit: '' } }),
  );
  // Without files kept on the device, a newer version of the server is ready at once.
  await page.addInitScript(() => {
    navigator.serviceWorker.register = () => Promise.reject(new Error('Not for this picture'));
  });
  await page.goto('/');
  await expect(page.locator('#update-status')).toHaveText('Version 9.9.9 is ready.');
  await page.screenshot({
    path: `${IMAGES}/update.png`,
    clip: await clipAround(page, '#update', 24),
  });
});

test('messages and details of an opened file', async ({ page }) => {
  const open = async (file: string) => {
    const text = await readFile(`examples/documents/${file}`, 'utf8');
    // In place of the dialog of the browser, which a test cannot operate.
    await page.evaluate(
      ([name, content]) => {
        const handle = { name, getFile: () => Promise.resolve(new File([content], name)) };
        Object.assign(window, { showOpenFilePicker: () => Promise.resolve([handle]) });
      },
      [file, text] as const,
    );
    await button(page, 'Open').click();
  };
  await open('weekend-trip.md');
  await expect(page.locator('#status')).toContainText('was opened with changes');
  await page.screenshot({
    path: `${IMAGES}/import-message.png`,
    clip: await clipAround(page, '#message', 16),
  });

  await open('product-launch.braintornado');
  await expect(node(page, 'Goals')).toBeVisible();
  await node(page, 'Goals').click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(1_500); // until the recovery copy is stored
  await page.keyboard.press('Alt+i');
  await page.screenshot({
    path: `${IMAGES}/details.png`,
    clip: await clipAround(page, '#details', 40),
  });
});

test('questions about unsaved work', async ({ page, context }) => {
  await node(page, 'Herbs').click();
  await button(page, 'Add child').click();
  await page.keyboard.type('Mint');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => localStorage.length)).toBeGreaterThan(0);
  await button(page, 'New').click();
  await page.screenshot({
    path: `${IMAGES}/unsaved.png`,
    clip: await clipAround(page, '#unsaved', 24),
  });
  await page.close();

  const next = await context.newPage();
  await next.goto('/');
  await expect(next.locator('#recovery')).toBeVisible();
  await next.screenshot({
    path: `${IMAGES}/recovery.png`,
    clip: await clipAround(next, '#recovery', 24),
  });
});

test('help', async ({ page }) => {
  await page.keyboard.press('F1');
  await page.screenshot({ path: `${IMAGES}/help.png` });
});
