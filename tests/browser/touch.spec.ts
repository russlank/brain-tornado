import { expect, test, type Page } from '@playwright/test';
import { camera, centerOf, drawn, node, open, outline, selected } from './diagram.ts';

interface Spot {
  readonly x: number;
  readonly y: number;
}
type Finger = 'down' | 'move' | 'up' | 'cancel';

test.use({ hasTouch: true });

const START = 'root(a(a1 a2 a3) b(b1) c)';
const field = (page: Page) => page.getByRole('textbox', { name: 'Title' });
const background = { x: 20, y: 20 };
/** Browsers report a tap a little later than Playwright has made it. */
const expectSelected = (page: Page, ...ids: string[]) =>
  expect.poll(() => selected(page)).toEqual(ids);
/** Longer than the editor waits for. */
const hold = (page: Page) =>
  expect(page.locator('#one .bt-dragged').first(), 'the idea is held').toBeVisible();

/**
 * Reports a finger as browsers do: all its events go to the element where it came down. Playwright
 * itself can only tap.
 */
function finger(page: Page, type: Finger, { x, y }: Spot, id = 1): Promise<void> {
  return page.evaluate(
    ([name, left, top, pointerId]) => {
      const fingers = ((window as { fingers?: Map<number, Element> }).fingers ??= new Map());
      if (name === 'down') {
        const element = document.elementFromPoint(left, top);
        if (element) fingers.set(pointerId, element);
      }
      fingers.get(pointerId)?.dispatchEvent(
        new PointerEvent(`pointer${name}`, {
          pointerId,
          pointerType: 'touch',
          clientX: left,
          clientY: top,
          buttons: name === 'down' || name === 'move' ? 1 : 0,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    [type, x, y, id] as const,
  );
}

const by = ({ x, y }: Spot, dx: number, dy: number): Spot => ({ x: x + dx, y: y + dy });

test('a tap selects, two taps rename', async ({ page }) => {
  await open(page);
  await node(page, 'b').tap();
  await expectSelected(page, 'b');
  await expect(field(page)).toHaveCount(0);
  await node(page, 'b').tap();
  await expect(field(page)).toBeFocused();
  await field(page).fill('New');
  await page.keyboard.press('Enter');
  expect(await outline(page)).toBe('root(a(a1 a2 a3) New(b1) c)');
  // Two taps on different ideas are just two taps.
  await node(page, 'a').tap();
  await node(page, 'c').tap();
  await expectSelected(page, 'c');
  await expect(field(page)).toHaveCount(0);
});

test('a tap near the circle of an idea still means the idea', async ({ page }) => {
  await open(page);
  const box = await node(page, 'b').locator('.bt-box').boundingBox();
  if (!box) throw new Error('The idea is not visible.');
  await page.touchscreen.tap(box.x + box.width - 4, box.y + box.height / 2);
  await expectSelected(page, 'b');
  await expect(node(page, 'b')).toHaveAttribute('aria-expanded', 'true');
  await node(page, 'b').locator('.bt-toggle').tap();
  await expect(node(page, 'b')).toHaveAttribute('aria-expanded', 'false');
});

test('a finger moves the view, also when it starts on an idea', async ({ page }) => {
  await open(page);
  const start = await centerOf(node(page, 'a1'));
  for (const from of [background, start]) {
    const before = await camera(page);
    await finger(page, 'down', from);
    await finger(page, 'move', by(from, 30, 10));
    await finger(page, 'move', by(from, 50, 40));
    await finger(page, 'up', by(from, 50, 40));
    const after = await camera(page);
    expect(after).toEqual({ x: before.x + 50, y: before.y + 40, scale: before.scale });
  }
  expect(await outline(page)).toBe(START);
  expect(await selected(page)).toEqual(['root']);
});

test('two fingers zoom at the place between them, and one goes on', async ({ page }) => {
  await open(page);
  const before = await camera(page);
  await finger(page, 'down', { x: 300, y: 200 }, 1);
  await finger(page, 'down', { x: 400, y: 200 }, 2);
  await finger(page, 'move', { x: 250, y: 200 }, 1);
  await finger(page, 'move', { x: 450, y: 200 }, 2);
  const zoomed = await camera(page);
  expect(zoomed.scale).toBeCloseTo(before.scale * 2);
  // What was between the fingers is still there.
  expect((350 - zoomed.x) / zoomed.scale).toBeCloseTo((350 - before.x) / before.scale);
  expect((200 - zoomed.y) / zoomed.scale).toBeCloseTo((200 - before.y) / before.scale);

  await finger(page, 'up', { x: 250, y: 200 }, 1);
  await finger(page, 'move', { x: 460, y: 220 }, 2);
  const moved = await camera(page);
  expect(moved.scale).toBe(zoomed.scale);
  expect(moved.x - zoomed.x).toBeCloseTo(10);
  expect(moved.y - zoomed.y).toBeCloseTo(20);
  await finger(page, 'up', { x: 460, y: 220 }, 2);
});

test('holding an idea and moving it drags its branch', async ({ page }) => {
  await open(page);
  const [from, to] = [await centerOf(node(page, 'b')), await centerOf(node(page, 'c'))];
  await finger(page, 'down', from);
  await hold(page);
  expect(await selected(page), 'not yet selected').toEqual(['root']);
  await finger(page, 'move', by(from, 0, 20));
  await finger(page, 'move', to);
  await finger(page, 'up', to);
  expect(await outline(page)).toBe('root(a(a1 a2 a3) c(b(b1)))');
  await expect(page.locator('.bt-drop > *, .bt-dragged, .bt-dragging')).toHaveCount(0);
});

test('holding an idea and releasing it adds it to the selection', async ({ page }) => {
  await open(page);
  await node(page, 'a1').tap();
  await expectSelected(page, 'a1');
  for (const [id, expected] of [
    ['b', ['a1', 'b']],
    ['c', ['a1', 'b', 'c']],
    ['b', ['a1', 'c']],
  ] as const) {
    const at = await centerOf(node(page, id));
    await finger(page, 'down', at);
    await hold(page);
    await finger(page, 'up', at);
    expect(await selected(page)).toEqual(expected);
  }
  await expect(page.locator('.bt-dragged, .bt-dragging')).toHaveCount(0);
});

test('a second finger and a lost one cancel a drag', async ({ page }) => {
  await open(page);
  const [from, to] = [await centerOf(node(page, 'b')), await centerOf(node(page, 'c'))];
  for (const end of ['second', 'lost'] as const) {
    await finger(page, 'down', from);
    await hold(page);
    await finger(page, 'move', to);
    await expect(page.locator('.bt-drop > *')).not.toHaveCount(0);
    if (end === 'second') {
      await finger(page, 'down', background, 2);
      await finger(page, 'up', background, 2);
      await finger(page, 'up', to);
    } else await finger(page, 'cancel', to);
    await expect(page.locator('.bt-drop > *, .bt-dragged, .bt-dragging')).toHaveCount(0);
    expect(await outline(page)).toBe(START);
  }
});

test('the view follows a drag to its edge', async ({ page }) => {
  await open(page);
  const from = await centerOf(node(page, 'b'));
  await finger(page, 'down', from);
  await hold(page);
  await finger(page, 'move', { x: 795, y: 200 });
  const before = await camera(page);
  await expect.poll(async () => before.x - (await camera(page)).x).toBeGreaterThan(50);
  await finger(page, 'cancel', { x: 795, y: 200 });
  const after = await camera(page);
  await drawn(page);
  expect(await camera(page)).toEqual(after);
});

test('a reference can be added and given up without a keyboard', async ({ page }) => {
  await open(page);
  const references = () => page.evaluate(() => window.session.document.references().length);
  const refer = () => page.evaluate(() => window.editor.run('refer'));
  await node(page, 'a1').tap();
  await expectSelected(page, 'a1');
  await refer();
  await expect(page.locator('.bt-hint')).toContainText('tap');
  await refer();
  await expect(page.locator('.bt-hint')).toHaveText('');
  await refer();
  await node(page, 'b').tap();
  await expect.poll(references).toBe(1);
});

test('a keyboard that only reports the end of the line commits too', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.editor.run('add-child'));
  await field(page).fill('x');
  await field(page).evaluate((element) =>
    element.dispatchEvent(
      new InputEvent('beforeinput', { inputType: 'insertLineBreak', cancelable: true }),
    ),
  );
  await expect(field(page)).toHaveCount(0);
  expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c x)');
});

test('real fingers do the same', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright can use several fingers only in Chromium.');
  await open(page);
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: Spot[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });

  const start = await centerOf(node(page, 'a1'));
  const before = await camera(page);
  await touch('touchStart', start);
  for (const step of [20, 40, 60]) await touch('touchMove', by(start, step, 0));
  await touch('touchEnd');
  await expect.poll(async () => (await camera(page)).x - before.x).toBeCloseTo(60);
  expect(await selected(page)).toEqual(['root']);

  await touch('touchStart', { x: 300, y: 200 }, { x: 400, y: 200 });
  for (const step of [10, 30, 50]) {
    await touch('touchMove', { x: 300 - step, y: 200 }, { x: 400 + step, y: 200 });
  }
  await touch('touchEnd');
  await expect.poll(async () => (await camera(page)).scale).toBeCloseTo(before.scale * 2, 1);

  await page.evaluate(() => window.editor.fitToView());
  await drawn(page);
  const [from, to] = [await centerOf(node(page, 'b')), await centerOf(node(page, 'c'))];
  await touch('touchStart', from);
  await hold(page);
  for (const share of [0.5, 1]) {
    await touch('touchMove', by(from, (to.x - from.x) * share, (to.y - from.y) * share));
  }
  await touch('touchEnd');
  await expect.poll(() => outline(page)).toBe('root(a(a1 a2 a3) c(b(b1)))');

  await drawn(page);
  // After holding, browsers may still report a click. It must not select only this idea.
  const other = await centerOf(node(page, 'a'));
  await touch('touchStart', other);
  await hold(page);
  await touch('touchEnd');
  await expectSelected(page, 'b', 'a');
});
