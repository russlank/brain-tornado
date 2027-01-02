import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { DocumentData } from '../../src/core/index.ts';
import {
  camera,
  centerOf,
  drawn,
  node,
  nodeIn,
  open,
  SAMPLE,
  selected,
  shownIds,
  tree,
} from './diagram.ts';

test.describe('scene', () => {
  test('follows edits, undo and loading, in reading order', async ({ page }) => {
    await open(page);
    expect(await shownIds(page)).toEqual(['root', 'a', 'a1', 'a2', 'a3', 'b', 'b1', 'c']);

    await page.evaluate(() => {
      window.session.execute({ type: 'move-branch', nodeId: 'a', parentId: 'c' });
      window.session.execute({ type: 'update-node', nodeId: 'b1', changes: { title: 'New' } });
      window.session.execute({ type: 'delete-branch', nodeId: 'a2' });
    });
    await drawn(page);
    expect(await shownIds(page)).toEqual(['root', 'b', 'b1', 'c', 'a', 'a1', 'a3']);
    await expect(node(page, 'b1').locator('.bt-text')).toHaveText('New');
    await expect(page.locator('#one .bt-edge')).toHaveCount(6);

    await page.evaluate(() => {
      while (window.session.undo());
    });
    await drawn(page);
    expect(await shownIds(page)).toEqual(['root', 'a', 'a1', 'a2', 'a3', 'b', 'b1', 'c']);

    // Far away from the document, to see that loading shows the new one.
    await page.evaluate(() => window.editor.view.setCamera({ x: 5000, y: 5000, scale: 3 }));
    await page.evaluate(
      (json) => void window.session.load(JSON.parse(json) as DocumentData),
      JSON.stringify(tree({ x: ['y'] })),
    );
    await drawn(page);
    expect(await shownIds(page)).toEqual(['x', 'y']);
    await expect(node(page, 'x')).toBeInViewport({ ratio: 1 });
  });

  test('describes the tree to assistive technology', async ({ page }) => {
    await open(page);
    const a2 = node(page, 'a2');
    await expect(a2).toHaveRole('treeitem');
    await expect(a2).toHaveAccessibleName('a2');
    await expect(a2).toHaveAttribute('aria-level', '3');
    await expect(a2).toHaveAttribute('aria-posinset', '2');
    await expect(a2).toHaveAttribute('aria-setsize', '3');
    await expect(node(page, 'a')).toHaveAttribute('aria-expanded', 'true');
    await expect(node(page, 'c')).not.toHaveAttribute('aria-expanded');
  });

  test('shows titles as text, never as markup', async ({ page }) => {
    const title = '<img src=x onerror="window.hacked=1"></text><script>window.hacked=1</script>';
    await open(page, tree({ root: ['a'] }, { a: title }));
    await expect(node(page, 'a')).toHaveAccessibleName(title);
    await expect(page.locator('#one').locator('img, script')).toHaveCount(0);
    expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
  });

  test('works with IDs that are special in selectors and markup', async ({ page }) => {
    const id = '"] <b> \\ #x';
    await open(page, tree({ root: [id], [id]: ['child'] }, { [id]: 'Odd' }));
    await page.getByRole('treeitem', { name: 'Odd' }).locator('.bt-text').click();
    expect(await page.evaluate(() => window.editor.view.activeId)).toBe(id);
  });

  test('keeps focus and unrelated elements while redrawing', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const input = document.createElement('input');
      document.querySelector('#one')?.append(input);
      input.focus();
      window.session.execute({ type: 'delete-branch', nodeId: 'a' });
    });
    await drawn(page);
    await expect(page.locator('#one input')).toBeFocused();
    await page.locator('#one svg').focus();
    await page.evaluate(() => window.session.undo());
    await drawn(page);
    await expect(page.locator('#one svg')).toBeFocused();
  });

  test('combines changes into one redraw per frame', async ({ page }) => {
    await open(page);
    const redraws = await page.evaluate(async () => {
      let count = 0;
      const text = document.querySelector('#one [data-node-id="c"] .bt-text') as Element;
      const observer = new MutationObserver((records) => (count += records.length));
      observer.observe(text, { childList: true });
      for (let i = 0; i < 20; i++) {
        const changes = { title: `Title ${i}` };
        window.session.execute({ type: 'update-node', nodeId: 'c', changes });
      }
      await window.fixture.drawn();
      return count;
    });
    expect(redraws).toBe(1);
    await expect(node(page, 'c').locator('.bt-text')).toHaveText('Title 19');
  });
});

test.describe('text', () => {
  const titles = {
    long: 'A long title that has to be wrapped because it is much wider than one line can be',
    word: 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft',
    japanese: '竜巻のように考えを集めて整理するための長い日本語の題名を折り返して表示する',
    arabic: 'عنوان طويل باللغة العربية يجب أن يلتف على أكثر من سطر واحد داخل العقدة',
    emoji: '👩‍👩‍👧 🌪️ '.repeat(12),
    endless: 'many words '.repeat(200),
    empty: '',
  };

  test('stays inside its node and is not shortened without a sign', async ({ page }) => {
    await open(page, tree({ root: Object.keys(titles) }, titles));
    for (const scale of [0.3, 0.77, 1, 2.6]) {
      await page.evaluate((value) => {
        window.editor.view.setCamera({ x: 0, y: 200, scale: value });
      }, scale);
      await drawn(page);
      for (const id of Object.keys(titles)) {
        const { box, text, widest } = await node(page, id).evaluate((group) => {
          const boundsOf = (selector: string) => {
            const { x, y, width, height } = (
              group.querySelector(selector) as SVGGraphicsElement
            ).getBBox();
            return { x, y, width, height };
          };
          const spans = [...group.querySelectorAll('tspan')];
          const widest = Math.max(...spans.map((span) => span.getComputedTextLength()));
          return { box: boundsOf('.bt-box'), text: boundsOf('.bt-text'), widest };
        });
        const details = `${id} at ${scale}: ${JSON.stringify({ box, text, widest })}`;
        expect(widest, details).toBeLessThanOrEqual(box.width - 20);
        expect(text.y, details).toBeGreaterThanOrEqual(0);
        expect(text.y + text.height, details).toBeLessThanOrEqual(box.height);
      }
    }
    await expect(node(page, 'endless').locator('tspan')).toHaveCount(6);
    await expect(node(page, 'endless').locator('tspan').last()).toHaveText(/…$/);
    await expect(node(page, 'long').locator('.bt-text')).not.toContainText('…');
    await expect(node(page, 'endless').locator('title')).toHaveText(titles.endless);
  });

  test('is measured again when a font has loaded', async ({ page }) => {
    // Any font with narrower letters than the fallback; the tests need no font file of their own.
    const path = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf';
    test.skip(!existsSync(path), 'This system does not have the font.');
    await page.route('**/late-font.ttf', (route) => route.fulfill({ path }));
    await open(page);
    await page.evaluate(async () => {
      window.editor.dispose();
      const options = { fontFamily: '"Late Font", monospace' };
      window.editor = window.fixture.edit('#one', window.session, options);
      const title = 'A title that is wide enough';
      window.session.execute({ type: 'update-node', nodeId: 'a', changes: { title } });
      await window.fixture.drawn();
    });
    const width = () =>
      node(page, 'a')
        .locator('.bt-box')
        .evaluate((box) => (box as SVGRectElement).getBBox().width);
    const before = await width();
    await page.evaluate(async () => {
      // Makes the browser collect garbage. WebKit then dropped listeners for fonts.
      for (let i = 0; i < 300; i += 1) {
        Array.from({ length: 20_000 }, (_, value) => ({ value }));
        if (i % 30 === 0) await new Promise((resolve) => setTimeout(resolve));
      }
      const font = new FontFace('Late Font', 'url(late-font.ttf)');
      document.fonts.add(font);
      await font.load();
    });
    await expect.poll(width).toBeLessThan(before - 10);
  });
});

test.describe('view', () => {
  test('a click selects a node without editing the document', async ({ page }) => {
    await open(page);
    await expect(node(page, 'root')).toHaveAttribute('aria-selected', 'true');
    await node(page, 'a2').click();
    await expect(node(page, 'a2')).toHaveAttribute('aria-selected', 'true');
    await expect(node(page, 'root')).toHaveAttribute('aria-selected', 'false');
    const svg = page.locator('#one svg');
    const activeId = await svg.getAttribute('aria-activedescendant');
    await expect(node(page, 'a2')).toHaveAttribute('id', activeId ?? '');
    const state = await page.evaluate(() => [window.session.revision, window.session.canUndo]);
    expect(state).toEqual([0, false]);
  });

  test('dragging the background pans', async ({ page }) => {
    await open(page);
    const before = await centerOf(node(page, 'root'));
    await page.mouse.move(400, 20);
    await page.mouse.down();
    await page.mouse.move(430, 45, { steps: 3 });
    // The pointer may leave the diagram while dragging.
    await page.mouse.move(460, 500, { steps: 3 });
    await page.mouse.up();
    await page.mouse.move(100, 100);
    await drawn(page);
    const after = await centerOf(node(page, 'root'));
    expect(after.x - before.x).toBeCloseTo(60, 0);
    expect(after.y - before.y).toBeCloseTo(480, 0);
  });

  test('dragging a node does not pan', async ({ page }) => {
    await open(page);
    const before = await camera(page);
    const { x, y } = await centerOf(node(page, 'a2'));
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 50, y + 50, { steps: 3 });
    await page.mouse.up();
    expect(await camera(page)).toEqual(before);
  });

  test('the wheel pans, and with Ctrl it zooms at the pointer', async ({ page }) => {
    await open(page);
    const start = await centerOf(node(page, 'a2'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.wheel(-30, 40);
    await drawn(page);
    const panned = await centerOf(node(page, 'a2'));
    expect(panned.x - start.x).toBeCloseTo(30, 0);
    expect(panned.y - start.y).toBeCloseTo(-40, 0);

    await page.mouse.move(panned.x, panned.y);
    const { scale } = await camera(page);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -40);
    await page.keyboard.up('Control');
    await drawn(page);
    const zoomed = await centerOf(node(page, 'a2'));
    expect((await camera(page)).scale).toBeGreaterThan(scale * 1.1);
    expect(zoomed.x).toBeCloseTo(panned.x, 0);
    expect(zoomed.y).toBeCloseTo(panned.y, 0);
    // The page itself was neither scrolled nor zoomed.
    expect(await page.evaluate(() => [scrollY, visualViewport?.scale])).toEqual([0, 1]);
  });

  test('selecting and toggling work when zoomed and panned', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.editor.view.setCamera({ x: -150, y: 330, scale: 2.5 }));
    await drawn(page);
    await node(page, 'a').locator('.bt-text').click();
    expect(await page.evaluate(() => window.editor.view.activeId)).toBe('a');
    const before = await centerOf(node(page, 'a'));
    await node(page, 'a').locator('.bt-toggle').click();
    await drawn(page);
    await expect(node(page, 'a1')).toHaveCount(0);
    // The toggled node stays under the pointer.
    const after = await centerOf(node(page, 'a'));
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.y).toBeCloseTo(before.y, 0);
  });

  test('fits a document that is much larger than the view', async ({ page }) => {
    const leaves = Array.from({ length: 300 }, (_, i) => `n${i}`);
    await open(page, tree({ root: leaves }));
    const host = await page.locator('#one').boundingBox();
    for (const id of ['root', 'n0', 'n299']) {
      const { x, y } = await centerOf(node(page, id));
      expect(x > 0 && x < (host?.width ?? 0) && y > 0 && y < (host?.height ?? 0), id).toBe(true);
    }
  });

  test('keeps the center when the container is resized', async ({ page }) => {
    await open(page);
    const before = await centerOf(node(page, 'root'));
    await page
      .locator('#one')
      .evaluate((host) => (host.style.cssText = 'width:600px;height:300px'));
    await drawn(page);
    const after = await centerOf(node(page, 'root'));
    expect(after.x - before.x).toBeCloseTo(-100, 0);
    expect(after.y - before.y).toBeCloseTo(-50, 0);
  });

  test('is fitted to the size that the page has when it is drawn', async ({ page }) => {
    await open(page);
    const shown = await page.evaluate(async () => {
      window.editor.dispose();
      const host = document.querySelector('#one') as HTMLElement;
      window.editor = window.fixture.edit('#one', window.session);
      host.style.height = '100px';
      await window.fixture.drawn();
      const { bottom } = host.getBoundingClientRect();
      return [...host.querySelectorAll('.bt-box')].every(
        (box) => box.getBoundingClientRect().bottom <= bottom,
      );
    });
    expect(shown).toBe(true);
  });

  test('is fitted when a hidden container appears', async ({ page }) => {
    await page.goto('');
    await page.waitForFunction(() => 'fixture' in window);
    await page.evaluate(async (json) => {
      const host = document.querySelector('#one') as HTMLElement;
      host.style.display = 'none';
      window.session = window.fixture.open(JSON.parse(json) as DocumentData);
      window.editor = window.fixture.edit('#one', window.session);
      await window.fixture.drawn();
      host.style.display = '';
      await window.fixture.drawn();
    }, JSON.stringify(SAMPLE));
    for (const id of ['root', 'a1', 'c']) {
      await expect(node(page, id)).toBeInViewport({ ratio: 1 });
    }
  });
});

test.describe('embedding', () => {
  test('two editors on one session share the document but not the view', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void window.fixture.edit('#two', window.session));
    await drawn(page);
    const two = page.locator('#two');
    await node(page, 'a').locator('.bt-toggle').click();
    await expect(node(page, 'a1')).toHaveCount(0);
    await expect(nodeIn(two, 'a1')).toBeVisible();
    await page.evaluate(() => window.session.execute({ type: 'delete-branch', nodeId: 'b' }));
    await expect(node(page, 'b')).toHaveCount(0);
    await expect(nodeIn(two, 'b')).toHaveCount(0);
    const ids = await page.locator('[id^="bt-"]').evaluateAll((all) => all.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('disposing removes everything, including work already scheduled', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async () => {
      const { editor, session, fixture } = window;
      const svg = document.querySelector('#one svg') as SVGSVGElement;
      session.execute({ type: 'delete-branch', nodeId: 'a' });
      editor.dispose();
      editor.dispose();
      const markup = svg.outerHTML;
      const cameraBefore = editor.view.camera;
      session.undo();
      document.body.append(svg);
      svg.dispatchEvent(new WheelEvent('wheel', { deltaY: 50, bubbles: true }));
      document.fonts.dispatchEvent(new Event('loading'));
      await fixture.drawn();
      const unchanged = svg.outerHTML === markup && editor.view.camera === cameraBefore;
      svg.remove();
      return { unchanged, children: document.querySelector('#one')?.childElementCount };
    });
    expect(result).toEqual({ unchanged: true, children: 0 });
  });

  test('leaves no memory in use after disposing', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright can collect garbage only in Chromium.');
    await open(page);
    const created = 20;
    // The session outlives the editors, so a forgotten subscription would keep them.
    await page.evaluate(async (count) => {
      const editors: WeakRef<object>[] = [];
      for (let i = 0; i < count; i += 1) {
        const editor = window.fixture.edit('#two', window.session);
        await window.fixture.drawn();
        editor.run('rename');
        editor.dispose();
        editors.push(new WeakRef(editor), new WeakRef(editor.view));
      }
      Object.assign(window, { editors });
    }, created);
    await page.locator('#one svg').click({ position: { x: 5, y: 5 } });
    const client = await page.context().newCDPSession(page);
    const remaining = async () => {
      await client.send('HeapProfiler.collectGarbage');
      return page.evaluate(() => {
        const { editors } = window as unknown as { editors: WeakRef<object>[] };
        return editors.filter((editor) => editor.deref()).length;
      });
    };
    // The browser itself may hold on to the last one, for example because it had the focus.
    await expect.poll(remaining).toBeLessThanOrEqual(2);
  });

  test('can be created again and again without doubled input', async ({ page }) => {
    await open(page);
    await page.evaluate(async () => {
      for (let i = 0; i < 20; i++) {
        window.editor.dispose();
        window.editor = window.fixture.edit('#one', window.session);
      }
      await window.fixture.drawn();
    });
    await expect(page.locator('#one svg')).toHaveCount(1);
    const before = await camera(page);
    await page.mouse.move(400, 200);
    await page.mouse.wheel(0, 40);
    await drawn(page);
    expect((await camera(page)).y).toBeCloseTo(before.y - 40);
  });
});

test('tags stand out in titles, and those of notes are below the title', async ({ page }) => {
  const data = tree({ root: ['a', 'b'] }, { a: 'Herbs #food and more', b: 'Beans' });
  const notes = '#Food #t1 #t2 #t3 #t4 #t5 #t6 #t7 #t8';
  const a = { ...data.nodes['a'], notes };
  await open(page, { ...data, nodes: { ...data.nodes, a } } as typeof data);
  await expect(node(page, 'a').locator('.bt-text .bt-tag')).toHaveText('#food');
  const labels = node(page, 'a').locator('.bt-tag-label');
  await expect(labels).toHaveText(['#t1', '#t2', '#t3', '#t4', '#t5', '#t6', '+2']);

  // Without a use for tags, their labels belong to the idea like its title.
  await labels.first().click();
  expect(await selected(page)).toEqual(['Herbs #food and more']);
  await page.keyboard.press('F2');
  const [field, label] = await Promise.all([
    page.getByRole('textbox', { name: 'Title' }).boundingBox(),
    labels.first().boundingBox(),
  ]);
  if (!field || !label) throw new Error('Something is not shown.');
  expect(field.y + field.height).toBeLessThan(label.y + label.height / 2);
});

test('references to ideas that the filter hides are not drawn', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const connect = (fromId: string, toId: string) =>
      window.session.execute({ type: 'set-reference', fromId, toId, arrows: 'end' });
    connect('a1', 'c');
    connect('a1', 'b1');
    window.editor.view.setFilter(() => new Set(['a1', 'b']));
  });
  await drawn(page);
  // The one to b1 ends at b, which stands for everything below it.
  await expect(page.locator('#one [data-reference]')).toHaveCount(1);
});
