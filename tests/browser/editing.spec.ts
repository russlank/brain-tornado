import { expect, test, type Page } from '@playwright/test';
import { camera, centerOf, drawn, node, open, outline, selected, tree } from './diagram.ts';

const START = 'root(a(a1 a2 a3) b(b1) c)';
const field = (page: Page) => page.getByRole('textbox', { name: 'Title' });
const svg = (page: Page) => page.locator('#one svg');
const revision = (page: Page) => page.evaluate(() => window.session.revision);

/** Opens the sample with the focus in the diagram and one node selected. */
async function openAt(page: Page, id: string) {
  await open(page);
  await page.evaluate((nodeId) => {
    window.editor.view.select(nodeId);
    window.editor.focus();
  }, id);
  await drawn(page);
}

test.describe('keyboard', () => {
  test('adds ideas quickly, each as one undo step', async ({ page }) => {
    await openAt(page, 'b');
    await page.keyboard.press('Tab');
    await page.keyboard.type('x');
    await page.keyboard.press('Enter');
    await expect(svg(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.type('y');
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1 x y) c)');
    expect(await selected(page)).toEqual(['y']);
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1 x) c)');
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe(START);
    await page.keyboard.press('Control+Shift+Z');
    await page.keyboard.press('Control+y');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1 x y) c)');
  });

  test('Enter on the root adds a child', async ({ page }) => {
    await openAt(page, 'root');
    await page.keyboard.press('Enter');
    await page.keyboard.type('new');
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c new)');
  });

  test('navigates with the arrow keys and extends the selection', async ({ page }) => {
    await openAt(page, 'root');
    for (const [key, expected] of [
      ['ArrowRight', ['b']],
      ['ArrowUp', ['a']],
      ['ArrowRight', ['a2']],
      ['Shift+ArrowDown', ['a2', 'a3']],
      ['ArrowDown', ['b1']],
      ['ArrowLeft', ['b']],
      ['Space', ['b']],
      ['ArrowRight', ['b']],
      ['ArrowRight', ['b1']],
      ['Home', ['root']],
      ['Escape', []],
      ['ArrowDown', ['root']],
    ] as const) {
      await page.keyboard.press(key);
      expect(await selected(page), key).toEqual(expected);
    }
  });

  test('deletes, duplicates and moves the selection', async ({ page }) => {
    await openAt(page, 'a1');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Alt+ArrowDown');
    expect(await outline(page)).toBe('root(a(a3 a1 a2) b(b1) c)');
    await page.keyboard.press('Alt+ArrowDown');
    expect(await outline(page)).toBe('root(a(a3 a1 a2) b(b1) c)');
    await page.keyboard.press('Control+d');
    expect(await outline(page)).toBe('root(a(a3 a1 a1 a2 a2) b(b1) c)');
    await page.keyboard.press('Delete');
    expect(await outline(page)).toBe('root(a(a3 a1 a2) b(b1) c)');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe(START);
  });

  test('deleting selects the next idea, the previous one, or the parent', async ({ page }) => {
    await openAt(page, 'a2');
    for (const expected of ['a3', 'a1', 'a']) {
      await page.keyboard.press('Backspace');
      expect(await selected(page)).toEqual([expected]);
    }
    await page.keyboard.press('Home');
    await page.keyboard.press('Delete');
    expect(await outline(page)).toBe('root(a b(b1) c)');
  });

  test('brings the idea it goes to into view', async ({ page }) => {
    const leaves = Array.from({ length: 60 }, (_, i) => `n${i}`);
    await open(page, tree({ root: leaves }));
    await page.evaluate(() => {
      window.editor.focus();
      window.editor.view.select('n0');
      window.editor.view.setCamera({ x: 0, y: 1400, scale: 1 });
    });
    for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowDown');
    await drawn(page);
    await expect(node(page, 'n25')).toBeInViewport({ ratio: 1 });
    const { y, height } = (await node(page, 'n25').boundingBox()) ?? { y: 0, height: 0 };
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + height).toBeLessThanOrEqual(400);
  });

  test('works only in the focused diagram, and Tab can leave it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.fixture.edit('#two', window.session);
      for (const [where, name] of [
        ['beforebegin', 'before'],
        ['afterend', 'after'],
      ] as const) {
        const input = Object.assign(document.createElement('input'), { ariaLabel: name });
        document.querySelector('#one')?.insertAdjacentElement(where, input);
      }
    });
    const [before, after] = [page.getByLabel('before'), page.getByLabel('after')];
    await before.focus();
    for (const key of ['a', 'Enter', 'Delete', 'Backspace', 'Control+z', 'ArrowDown']) {
      await page.keyboard.press(key);
    }
    expect(await revision(page)).toBe(0);
    await page.keyboard.press('Tab');
    await expect(svg(page)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(before).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(after).toBeFocused();
    expect(await revision(page)).toBe(0);
  });

  test('can be configured', async ({ page }) => {
    await open(page);
    const label = await page.evaluate(() => {
      window.editor.dispose();
      const keys = [{ key: 'j', action: 'add-child' }] as const;
      window.editor = window.fixture.edit('#one', window.session, { keys });
      window.editor.focus();
      return [window.editor.describe('add-child'), window.editor.describe('delete')];
    });
    expect(label).toEqual(['Add child (J)', 'Delete']);
    await page.keyboard.press('Delete');
    await page.keyboard.press('j');
    await expect(field(page)).toBeFocused();
  });
});

test.describe('title editing', () => {
  test('double-click renames in one undo step', async ({ page }) => {
    await openAt(page, 'root');
    await node(page, 'a2').dblclick();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('a2');
    await page.keyboard.type('two');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('lines');
    await page.keyboard.press('Enter');
    await expect(field(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.session.document.get('a2')?.title)).toBe('two\nlines');
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe(START);
    expect(await page.evaluate(() => window.session.canUndo)).toBe(false);
  });

  test('Escape cancels, and leaving the field commits', async ({ page }) => {
    await openAt(page, 'c');
    await page.keyboard.press('F2');
    await page.keyboard.type('gone');
    await page.keyboard.press('Escape');
    await expect(svg(page)).toBeFocused();
    expect([await outline(page), await revision(page)]).toEqual([START, 0]);
    await page.keyboard.press('F2');
    await page.keyboard.type('kept');
    await node(page, 'a').click();
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) kept)');
    expect(await selected(page)).toEqual(['a']);
    await page.keyboard.press('F2');
    await page.keyboard.press('Enter');
    expect(await revision(page)).toBe(1);
  });

  test('a new idea without a title disappears without a trace', async ({ page }) => {
    await openAt(page, 'a2');
    for (const key of ['Escape', 'Enter']) {
      await page.keyboard.press('Enter');
      await expect(field(page)).toBeFocused();
      await page.keyboard.press(key);
      expect(await outline(page)).toBe(START);
      expect(await selected(page)).toEqual(['a2']);
    }
    const state = () => {
      const { canUndo, canRedo, hasUnsavedChanges } = window.session;
      return [canUndo, canRedo, hasUnsavedChanges];
    };
    expect(await page.evaluate(state)).toEqual([false, false, false]);
  });

  for (const key of ['Escape', 'Enter']) {
    test(`giving up a new idea with ${key} keeps what can be redone`, async ({ page }) => {
      await openAt(page, 'c');
      await page.keyboard.press('F2');
      await page.keyboard.type('renamed');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Tab');
      // Refused once, which must not change the result.
      await field(page).fill('x'.repeat(10_001));
      await page.keyboard.press('Enter');
      await field(page).fill('');
      await page.keyboard.press(key);
      expect(await outline(page)).toBe(START);
      await page.keyboard.press('Control+y');
      expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) renamed)');
      expect(await page.evaluate(() => window.session.canRedo)).toBe(false);
    });
  }

  test('giving up a new idea keeps an edit that was made meanwhile', async ({ page }) => {
    await openAt(page, 'c');
    await page.keyboard.press('Tab');
    await page.evaluate(() =>
      window.session.execute({ type: 'update-node', nodeId: 'a', changes: { title: 'other' } }),
    );
    await page.keyboard.press('Escape');
    expect(await outline(page)).toBe('root(other(a1 a2 a3) b(b1) c)');
  });

  test('an untouched title does not replace a newer one', async ({ page }) => {
    await openAt(page, 'c');
    const change = (title: string) =>
      page.evaluate((value) => {
        window.session.execute({ type: 'update-node', nodeId: 'c', changes: { title: value } });
      }, title);
    await page.keyboard.press('F2');
    await change('newer');
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) newer)');
    // Text that was typed counts, and undo brings the other one back.
    await page.keyboard.press('F2');
    await change('newest');
    await page.keyboard.type('typed');
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) typed)');
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) newest)');
  });

  test('holding Enter adds only one idea', async ({ page }) => {
    await openAt(page, 'c');
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type('d');
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c d)');
  });

  test('shortcuts of the diagram do not work in the field', async ({ page }) => {
    await openAt(page, 'c');
    await page.keyboard.press('F2');
    await page.keyboard.type('one two');
    for (const key of ['Backspace', 'Home', 'Delete', 'ArrowRight', 'Space', 'Control+z']) {
      await page.keyboard.press(key);
    }
    expect([await outline(page), await revision(page)]).toEqual([START, 0]);
    expect(await selected(page)).toEqual(['c']);
    await expect(field(page)).toBeFocused();
  });

  test('an input method can use Enter and Escape', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright can compose text only in Chromium.');
    await openAt(page, 'c');
    await page.keyboard.press('F2');
    const client = await page.context().newCDPSession(page);
    await client.send('Input.imeSetComposition', {
      text: 'にほん',
      selectionStart: 3,
      selectionEnd: 3,
    });
    // As browsers report the keys that confirm or reject a word.
    for (const key of ['Enter', 'Escape', 'Tab']) {
      for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
        await field(page).dispatchEvent('keydown', { key, cancelable: true, ...init });
      }
    }
    await expect(field(page)).toHaveValue('にほん');
    expect(await revision(page)).toBe(0);
    await client.send('Input.insertText', { text: '日本' });
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) 日本)');
  });

  test('a refused title stays open and is reported', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.editor.dispose();
      const onRejected = (error: { code: string }) => (document.title = error.code);
      window.editor = window.fixture.edit('#one', window.session, { onRejected });
      window.editor.view.select('c');
      window.editor.focus();
      window.editor.run('add-child');
    });
    await field(page).fill('x'.repeat(10_001));
    await page.keyboard.press('Enter');
    await expect(field(page)).toBeFocused();
    await expect(page).not.toHaveTitle('Embedding fixture');
    expect(await page.evaluate(() => window.editor.run('undo'))).toBe(false);
    await field(page).fill('short');
    await page.keyboard.press('Enter');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c(short))');
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe(START);
    expect(await page.evaluate(() => window.session.canUndo)).toBe(false);
  });

  test('the field covers its node at every zoom', async ({ page }) => {
    await openAt(page, 'a2');
    for (const scale of [0.4, 1, 2.2]) {
      await page.evaluate((value) => {
        window.editor.view.setCamera({ x: 100, y: 200, scale: value });
      }, scale);
      await page.keyboard.press('F2');
      await drawn(page);
      const box = await field(page).boundingBox();
      const center = await centerOf(node(page, 'a2'));
      expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo(center.x, 0);
      expect(center.y).toBeGreaterThan(box?.y ?? 0);
      expect(center.y).toBeLessThan((box?.y ?? 0) + (box?.height ?? 0));
      await page.keyboard.press('Escape');
    }
  });

  test('ends when another view deletes the idea or a document is loaded', async ({ page }) => {
    await openAt(page, 'c');
    await page.keyboard.press('F2');
    await page.evaluate(() => window.session.execute({ type: 'delete-branch', nodeId: 'c' }));
    await expect(field(page)).toHaveCount(0);
    await page.evaluate(() => {
      window.editor.focus();
      window.editor.run('add-child');
      window.session.load(window.session.document.toData());
    });
    await expect(field(page)).toHaveCount(0);
  });

  test('disposing keeps the text', async ({ page }) => {
    await openAt(page, 'c');
    await page.keyboard.press('F2');
    await page.keyboard.type('kept');
    await page.evaluate(() => window.editor.dispose());
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) kept)');
  });

  test('disposing leaves no empty idea when its title is refused', async ({ page }) => {
    await openAt(page, 'c');
    await page.keyboard.press('Tab');
    await field(page).fill('x'.repeat(10_001));
    await page.evaluate(() => window.editor.dispose());
    expect(await outline(page)).toBe(START);
  });
});

test.describe('dragging', () => {
  /** Drags to a point in the target, as fractions of its size, without releasing the button. */
  async function dragTo(page: Page, from: string, to: string, at = { x: 0.5, y: 0.5 }) {
    const start = await centerOf(node(page, from));
    const box = await node(page, to).locator('.bt-box').boundingBox();
    if (!box) throw new Error('The target is not visible.');
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * at.x, box.y + box.height * at.y, { steps: 5 });
  }
  const upper = { x: 0.5, y: 0.1 };
  const lower = { x: 0.5, y: 0.9 };
  const expectNoTraces = async (page: Page) => {
    await expect(page.locator('.bt-drop > *, .bt-dragged, .bt-dragging')).toHaveCount(0);
  };

  for (const [name, view] of [
    ['fitted', undefined],
    ['zoomed in and panned', { x: 60, y: 175, scale: 1.4 }],
    ['zoomed out and panned', { x: 300, y: 150, scale: 0.5 }],
  ] as const) {
    test(`moves branches when ${name}`, async ({ page }) => {
      await open(page);
      if (view) await page.evaluate((value) => window.editor.view.setCamera(value), view);
      await drawn(page);
      const before = await camera(page);
      for (const [from, to, at, expected] of [
        ['b', 'a1', upper, 'root(a(b(b1) a1 a2 a3) c)'],
        ['b', 'a3', lower, 'root(a(a1 a2 a3 b(b1)) c)'],
        ['b', 'c', undefined, 'root(a(a1 a2 a3) c(b(b1)))'],
        ['a1', 'a3', lower, 'root(a(a2 a3 a1) b(b1) c)'],
        ['a3', 'a1', upper, 'root(a(a3 a1 a2) b(b1) c)'],
        ['a1', 'root', undefined, 'root(a(a2 a3) b(b1) c a1)'],
      ] as const) {
        await dragTo(page, from, to, at);
        await expect(page.locator('.bt-drop-marker')).toHaveCount(1);
        await page.mouse.up();
        expect(await outline(page)).toBe(expected);
        await expectNoTraces(page);
        // One step brings everything back.
        await page.evaluate(() => window.session.undo());
        expect(await outline(page)).toBe(START);
        expect(await page.evaluate(() => window.session.canUndo)).toBe(false);
        await page.evaluate((value) => window.editor.view.setCamera(value), before);
        await drawn(page);
      }
    });
  }

  test('invalid places show it and change nothing', async ({ page }) => {
    await open(page);
    for (const [from, to] of [
      ['a', 'a2'],
      ['a', 'a'],
      ['root', 'b'],
    ] as const) {
      await dragTo(page, from, to, { x: 0.4, y: 0.4 });
      await expect(page.locator('.bt-drop-forbidden')).toHaveCount(1);
      await expect(page.locator('.bt-drop-marker')).toHaveCount(0);
      await page.mouse.up();
      await expectNoTraces(page);
    }
    // Far away from every node.
    const start = await centerOf(node(page, 'c'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(790, 390, { steps: 4 });
    await expect(page.locator('.bt-drop > *')).toHaveCount(0);
    await page.mouse.up();
    expect([await outline(page), await revision(page)]).toEqual([START, 0]);
  });

  test('the places before, after and inside look different', async ({ page }) => {
    await open(page);
    const looks = [];
    for (const at of [upper, { x: 0.5, y: 0.5 }, lower]) {
      await dragTo(page, 'c', 'a2', at);
      looks.push(await page.locator('.bt-drop').innerHTML());
      await page.keyboard.press('Escape');
      await page.mouse.up();
    }
    expect(new Set(looks).size).toBe(3);
  });

  test('can be canceled', async ({ page }) => {
    await openAt(page, 'c');
    // Browsers number their pointers differently.
    await page.evaluate(() =>
      addEventListener('pointerdown', ({ pointerId }) => (window.name = String(pointerId))),
    );
    const cancellations: (() => Promise<unknown>)[] = [
      () => page.keyboard.press('Escape'),
      () =>
        svg(page).evaluate((element) => {
          const pointerId = Number(window.name);
          element.dispatchEvent(new PointerEvent('pointercancel', { pointerId, bubbles: true }));
        }),
      () => svg(page).evaluate((element) => element.releasePointerCapture(Number(window.name))),
      () => page.evaluate(() => window.editor.dispose()),
    ];
    for (const cancel of cancellations) {
      await dragTo(page, 'c', 'a2');
      await expect(page.locator('.bt-drop-marker')).toHaveCount(1);
      await cancel();
      await page.mouse.move(300, 200);
      await expectNoTraces(page);
      await page.mouse.up();
      expect([await outline(page), await revision(page)]).toEqual([START, 0]);
    }
  });

  test('the wheel pans while dragging', async ({ page }) => {
    await open(page);
    await dragTo(page, 'c', 'a2');
    await page.mouse.wheel(0, 60);
    await drawn(page);
    const { x, y } = await centerOf(node(page, 'b1'));
    await page.mouse.move(x, y, { steps: 3 });
    await page.mouse.up();
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1(c)))');
  });

  test('Escape during a drag keeps the selection', async ({ page }) => {
    await openAt(page, 'c');
    await dragTo(page, 'c', 'a2');
    await page.keyboard.press('Escape');
    expect(await selected(page)).toEqual(['c']);
    await page.mouse.up();
  });

  test('a change from elsewhere ends the drag', async ({ page }) => {
    await open(page);
    await dragTo(page, 'c', 'a2');
    await page.evaluate(() => window.session.execute({ type: 'delete-branch', nodeId: 'a' }));
    await expectNoTraces(page);
    await page.mouse.up();
    expect(await outline(page)).toBe('root(b(b1) c)');
  });

  test('a press released elsewhere does not become a drag', async ({ page }) => {
    await open(page);
    const { x, y } = await centerOf(node(page, 'c'));
    const press = { pointerId: 1, bubbles: true, clientX: x, clientY: y };
    await node(page, 'c').dispatchEvent('pointerdown', { ...press, button: 0, buttons: 1 });
    await page.mouse.move(x, y);
    await page.mouse.move(x - 60, y - 60, { steps: 4 });
    await expectNoTraces(page);
  });

  test('takes the whole selection along, in order and once', async ({ page }) => {
    await open(page);
    await node(page, 'b').click();
    for (const id of ['a3', 'a1', 'b1']) await node(page, id).click({ modifiers: ['Control'] });
    expect(await selected(page)).toEqual(['b', 'a3', 'a1', 'b1']);
    await dragTo(page, 'a3', 'c');
    await page.mouse.up();
    expect(await outline(page)).toBe('root(a(a2) c(a1 a3 b(b1)))');
    await page.evaluate(() => window.session.undo());
    expect(await outline(page)).toBe(START);
  });
});

test.describe('clipboard', () => {
  test('copies, pastes and cuts branches with new IDs', async ({ page }) => {
    await openAt(page, 'b');
    await node(page, 'a2').click({ modifiers: ['Control'] });
    await page.keyboard.press('Control+c');
    await node(page, 'c').click();
    await page.keyboard.press('Control+v');
    expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c(a2 b(b1)))');
    expect(await selected(page)).toEqual(['a2', 'b']);
    const isNew = await page.evaluate(() =>
      window.editor.view.selectedIds.every((id) => id !== 'a2' && id !== 'b'),
    );
    expect(isNew).toBe(true);
    await page.keyboard.press('Control+x');
    expect(await outline(page)).toBe(START);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    expect(await outline(page)).toBe(START);
    expect(await page.evaluate(() => window.session.canUndo)).toBe(false);
  });

  /** Pastes data from outside; returns whether the editor used it. */
  const paste = (page: Page, type: string, text: string) =>
    page.evaluate(
      ([format, content]) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData(format, content);
        const init = { clipboardData, bubbles: true, cancelable: true };
        return !document.body.dispatchEvent(new ClipboardEvent('paste', init));
      },
      [type, text] as const,
    );

  test('ignores or refuses foreign and damaged data', async ({ page }) => {
    await openAt(page, 'c');
    const type = 'application/x-braintornado+json';
    expect(await paste(page, 'text/plain', 'text')).toBe(false);
    for (const json of ['{', '[]', '{}', '[null]', '[1]', '[{"rootId":"x","nodes":{}}]']) {
      await paste(page, type, json);
      expect(await revision(page), json).toBe(0);
    }
    const loop = { rootId: 'x', nodes: { x: { id: 'x', title: '', children: ['x'] } } };
    await paste(page, type, JSON.stringify([loop]));
    expect([await outline(page), await revision(page)]).toEqual([START, 0]);
  });

  test('gives other programs an indented outline, and leaves text fields alone', async ({
    page,
  }) => {
    await openAt(page, 'a');
    await page.keyboard.press('Control+c');
    await page.evaluate(() => {
      const target = document.body.appendChild(document.createElement('textarea'));
      target.setAttribute('aria-label', 'other');
      target.focus();
    });
    await page.keyboard.press('Control+v');
    await expect(page.getByLabel('other')).toHaveValue('a\n\ta1\n\ta2\n\ta3');
    await page.keyboard.press('Control+x');
    expect([await outline(page), await revision(page)]).toEqual([START, 0]);
  });
});

test('ideas with notes are marked', async ({ page }) => {
  await openAt(page, 'c');
  await expect(page.locator('.bt-notes')).toHaveCount(0);
  await page.evaluate(() =>
    window.session.execute({ type: 'update-node', nodeId: 'c', changes: { notes: 'More' } }),
  );
  await expect(node(page, 'c').locator('.bt-notes')).toHaveCount(1);
  await page.evaluate(() => window.session.undo());
  await expect(page.locator('.bt-notes')).toHaveCount(0);
});
