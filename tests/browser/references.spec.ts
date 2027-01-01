import { expect, test, type Page } from '@playwright/test';
import { centerOf, drawn, node, open, outline, selected, SAMPLE, tree } from './diagram.ts';

const svg = (page: Page) => page.locator('#one svg').first();
const lines = (page: Page) => page.locator('#one .bt-reference');
const hint = (page: Page) => page.locator('#one .bt-hint');

/** All references as `from arrows to`, with an asterisk at the selected one. */
const references = (page: Page) =>
  page.evaluate(() => {
    const chosen = window.editor.view.selectedReference;
    return window.session.document
      .references()
      .map(({ fromId, toId, arrows }) => {
        const isChosen = chosen?.fromId === fromId && chosen.toId === toId;
        return `${fromId} ${arrows} ${toId}${isChosen ? ' *' : ''}`;
      })
      .sort();
  });

async function openAt(page: Page, id: string, data = SAMPLE) {
  await open(page, data);
  await page.evaluate((nodeId) => {
    window.editor.view.select(nodeId);
    window.editor.focus();
  }, id);
  await drawn(page);
}

async function connect(page: Page, ...pairs: [string, string][]) {
  await page.evaluate((all) => {
    for (const [fromId, toId] of all) {
      window.session.execute({ type: 'set-reference', fromId, toId, arrows: 'end' });
    }
  }, pairs);
  await drawn(page);
}

/** A point in the middle of the line of the first reference. */
const middleOfLine = (page: Page) =>
  lines(page)
    .first()
    .locator('.bt-reference-line')
    .evaluate((path: SVGPathElement) => {
      const point = path.getPointAtLength(path.getTotalLength() / 2);
      const { x, y } = point.matrixTransform(path.getScreenCTM() ?? undefined);
      return { x, y };
    });

test('connects two ideas with the keyboard, as one undo step', async ({ page }) => {
  await openAt(page, 'a1');
  await page.keyboard.press('r');
  await expect(hint(page)).toContainText('Escape cancels');
  // At the idea where it starts, nothing can be chosen.
  await page.keyboard.press('Enter');
  await expect(hint(page)).toContainText('Escape cancels');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await drawn(page);
  await expect(page.locator('#one .bt-drop-reference')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await drawn(page);
  expect(await references(page)).toEqual(['a1 end b *']);
  expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c)');
  await expect(hint(page)).toBeEmpty();
  await expect(page.locator('#one .bt-drop-reference')).toHaveCount(0);
  await expect(lines(page)).toHaveClass(/bt-selected/);
  await page.keyboard.press('Control+z');
  await drawn(page);
  await expect(lines(page)).toHaveCount(0);
  expect(await selected(page)).toEqual(['a1']);
});

test('connects with the mouse, and Escape or an edit cancels', async ({ page }) => {
  await openAt(page, 'a1');
  await page.keyboard.press('r');
  await page.keyboard.press('Escape');
  await expect(hint(page)).toBeEmpty();
  expect(await selected(page)).toEqual(['a1']);

  await page.keyboard.press('r');
  await page.evaluate(() => window.session.execute({ type: 'delete-branch', nodeId: 'a2' }));
  await expect(hint(page)).toBeEmpty();

  await page.keyboard.press('r');
  const { x, y } = await centerOf(node(page, 'c'));
  await page.mouse.click(x, y);
  expect(await references(page)).toEqual(['a1 end c *']);
});

test('connects two selected ideas at once, and selects a reference that exists', async ({
  page,
}) => {
  await openAt(page, 'a2');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('r');
  expect(await references(page)).toEqual(['a2 end a3 *']);
  await page.evaluate(() => {
    window.editor.view.select('a3');
    window.editor.view.toggleSelected('a2');
  });
  await page.keyboard.press('r');
  expect(await references(page)).toEqual(['a2 end a3 *']);
});

test('changes the arrows in a circle and deletes', async ({ page }) => {
  await openAt(page, 'a1');
  await connect(page, ['a1', 'c']);
  await page.keyboard.press('Shift+R');
  const seen = [await references(page)];
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('a');
    seen.push(await references(page));
  }
  expect(seen.flat()).toEqual([
    'a1 end c *',
    'c end a1 *',
    'c both a1 *',
    'c none a1 *',
    'a1 end c *',
  ]);
  await page.keyboard.press('Delete');
  expect(await references(page)).toEqual([]);
  expect(await selected(page)).toEqual(['a1']);
});

test('is selected by click and by keys, which also go to its ends', async ({ page }) => {
  await openAt(page, 'root');
  await connect(page, ['a1', 'b1'], ['b1', 'c']);
  const { x, y } = await middleOfLine(page);
  const before = await page.evaluate(() => window.editor.view.camera);
  await page.mouse.click(x, y);
  expect((await references(page)).filter((line) => line.endsWith('*'))).toHaveLength(1);
  expect(await page.evaluate(() => window.editor.view.camera)).toEqual(before);
  await page.keyboard.press('Escape');
  expect(await references(page)).toEqual(['a1 end b1', 'b1 end c']);

  await page.keyboard.press('Shift+R');
  expect(await references(page)).toEqual(['a1 end b1 *', 'b1 end c']);
  await page.keyboard.press('Shift+R');
  expect(await references(page)).toEqual(['a1 end b1', 'b1 end c *']);
  await page.keyboard.press('Shift+R');
  await page.keyboard.press('ArrowRight');
  expect(await selected(page)).toEqual(['b1']);
  await page.evaluate(() => window.editor.view.selectReference('a1', 'b1'));
  await page.keyboard.press('ArrowLeft');
  expect(await selected(page)).toEqual(['a1']);
});

test('leads to the collapsed branch that hides an end', async ({ page }) => {
  await openAt(page, 'root');
  await connect(page, ['a1', 'c'], ['a2', 'c'], ['a1', 'a3']);
  await expect(lines(page)).toHaveCount(3);
  await page.evaluate(() => window.editor.view.setCollapsed('a', true));
  await drawn(page);
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page)).toHaveAttribute('data-reference', '["a","c"]');
  const { x, y } = await middleOfLine(page);
  await page.mouse.click(x, y);
  await drawn(page);
  expect(await page.evaluate(() => window.editor.view.isCollapsed('a'))).toBe(false);
  await expect(lines(page)).toHaveCount(3);
});

test('a line for several references is marked when any of them is selected', async ({ page }) => {
  await openAt(page, 'root');
  await connect(page, ['c', 'a1'], ['c', 'a']);
  await page.evaluate(() => {
    window.editor.view.setCollapsed('a', true);
    window.editor.view.selectReference('c', 'a');
  });
  await drawn(page);
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page)).toHaveClass(/bt-selected/);
  expect(await references(page)).toEqual(['c end a *', 'c end a1']);
});

test('is described to assistive technology as text', async ({ page }) => {
  const data = tree({ root: ['a', 'b'] }, { a: '<b>Herbs</b>', b: '' });
  await openAt(page, 'root', data);
  await connect(page, ['a', 'b']);
  await expect(node(page, 'a')).toHaveAttribute('aria-description', 'Refers to Untitled');
  await expect(node(page, 'b')).toHaveAttribute('aria-description', 'Referred to by <b>Herbs</b>');
  await expect(svg(page).locator('b')).toHaveCount(0);
});

test('dragging an idea ends the choice', async ({ page }) => {
  await openAt(page, 'a1');
  await page.keyboard.press('r');
  const from = await centerOf(node(page, 'b1'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
  await expect(hint(page)).toBeEmpty();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await references(page)).toEqual([]);
});

test('goes along when both ideas are copied, cut or duplicated together', async ({ page }) => {
  await openAt(page, 'a1');
  await page.evaluate(() => {
    const reference = { type: 'set-reference', fromId: 'a1', arrows: 'end' } as const;
    window.session.execute({ ...reference, toId: 'b1', label: 'needs' });
    window.session.execute({ ...reference, toId: 'c' });
    window.editor.view.select('b1', 'a1');
  });
  /** References between the selected ideas, with their titles. */
  const between = () =>
    page.evaluate(() => {
      const { document } = window.session;
      const ids = window.editor.view.selectedIds;
      const title = (id: string) => document.get(id)?.title;
      return document
        .references()
        .filter(({ fromId, toId }) => ids.includes(fromId) && ids.includes(toId))
        .map(({ fromId, toId, label }) => `${title(fromId)} ${label} ${title(toId)}`);
    });
  const count = () => page.evaluate(() => window.session.document.references().length);

  await page.keyboard.press('Control+d');
  expect(await selected(page)).toEqual(['a1', 'b1']);
  expect([await between(), await count()]).toEqual([['a1 needs b1'], 3]);

  await page.keyboard.press('Control+x');
  expect(await count()).toBe(2);
  await page.evaluate(() => window.editor.view.select('c'));
  await page.keyboard.press('Control+v');
  expect(await outline(page)).toBe('root(a(a1 a2 a3) b(b1) c(a1 b1))');
  expect([await between(), await count()]).toEqual([['a1 needs b1'], 3]);
});

test.describe('label', () => {
  const field = (page: Page) => page.getByRole('textbox', { name: 'Label' });
  const label = (page: Page) => lines(page).first().locator('text');

  test('is written with F2, changed, and removed when empty', async ({ page }) => {
    await openAt(page, 'a1');
    await connect(page, ['a1', 'c']);
    await page.keyboard.press('Shift+R');
    await expect(label(page)).toHaveCount(0);
    await page.keyboard.press('F2');
    await page.keyboard.type('needs');
    const fieldBox = await field(page).boundingBox();
    await page.keyboard.press('Enter');
    await expect(label(page)).toHaveText('needs');
    await expect(svg(page)).toBeFocused();
    await expect(node(page, 'a1')).toHaveAttribute('aria-description', 'Refers to c (needs)');
    // The field was where the label is now.
    const box = await label(page).boundingBox();
    if (!box || !fieldBox) throw new Error();
    expect(Math.abs(box.x + box.width / 2 - fieldBox.x - fieldBox.width / 2)).toBeLessThan(3);
    expect(box.y).toBeGreaterThan(fieldBox.y - 3);
    expect(box.y + box.height).toBeLessThan(fieldBox.y + fieldBox.height + 3);

    await page.keyboard.press('a');
    await drawn(page);
    await expect(label(page)).toHaveText('needs');
    await page.keyboard.press('F2');
    await page.keyboard.type('x');
    await page.keyboard.press('Escape');
    await expect(label(page)).toHaveText('needs');
    await page.keyboard.press('F2');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    await expect(label(page)).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(label(page)).toHaveText('needs');
    expect(await references(page)).toHaveLength(1);
  });

  test('is edited with a double-click on the line or the label', async ({ page }) => {
    await openAt(page, 'root');
    await connect(page, ['a1', 'c']);
    const { x, y } = await middleOfLine(page);
    await page.mouse.dblclick(x, y);
    await page.keyboard.type('<b>near</b>');
    await page.keyboard.press('Enter');
    await expect(label(page)).toHaveText('<b>near</b>');
    await label(page).dblclick();
    await expect(field(page)).toHaveValue('<b>near</b>');
    await page.evaluate(() =>
      window.session.execute({ type: 'remove-reference', fromId: 'a1', toId: 'c' }),
    );
    await expect(field(page)).toHaveCount(0);
  });

  test('is not shown on a line that stands for several references', async ({ page }) => {
    await openAt(page, 'root');
    await connect(page, ['a1', 'c'], ['a2', 'c']);
    await page.evaluate(() => {
      const [first] = window.session.document.references();
      if (first) window.session.execute({ type: 'set-reference', ...first, label: 'one' });
    });
    await expect(page.locator('#one .bt-reference text')).toHaveCount(1);
    await page.evaluate(() => window.editor.view.setCollapsed('a', true));
    await expect(page.locator('#one .bt-reference text')).toHaveCount(0);
  });

  test('is in the exported picture', async ({ page }) => {
    await openAt(page, 'root');
    const text = await page.evaluate(() => {
      window.session.execute({
        type: 'set-reference',
        fromId: 'a1',
        toId: 'c',
        arrows: 'end',
        label: 'a < b',
      });
      return window.editor.exportSvg().text;
    });
    expect(text).toContain('<title>a &lt; b</title>');
    expect(text).toMatch(/<text [^>]*>a &lt; b<\/text>/);
  });
});
