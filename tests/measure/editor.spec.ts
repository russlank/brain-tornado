import { cpus } from 'node:os';
import { expect, test } from '@playwright/test';
import type { DocumentData, IdeaNode, NodeReference } from '../../src/core/index.ts';
import { centerOf, drawn, node, open } from '../browser/diagram.ts';

const REPETITIONS = 15;

/** A tree in which every idea has up to `width` children, filled level by level. */
function createTree(size: number, width: number): DocumentData {
  const nodes: Record<string, IdeaNode> = {};
  for (let i = 0; i < size; i += 1) {
    const children = Array.from({ length: width }, (_, k) => i * width + k + 1);
    const inside = children.filter((child) => child < size).map((child) => `n${child}`);
    nodes[`n${i}`] = { id: `n${i}`, title: `Idea ${i} with a usual title`, children: inside };
  }
  return { documentId: 'measure', rootId: 'n0', nodes };
}

/** Every second idea refers to one of another branch, with a label. */
function withReferences(data: DocumentData): DocumentData {
  const all = Object.values(data.nodes);
  const nodes = all.map((node, i): IdeaNode => {
    if (i % 2 === 0) return node;
    // An odd distance leads to an idea that has none, so that no two refer to each other.
    const toId = `n${(i + 251) % all.length}`;
    const reference: NodeReference = { toId, arrows: 'end', label: `Label ${i}` };
    return { ...node, references: [reference] };
  });
  return { ...data, nodes: Object.fromEntries(nodes.map((node) => [node.id, node])) };
}

const TREES = [
  ['100 ideas', createTree(100, 4)],
  ['500 ideas', createTree(500, 4)],
  ['1,000 ideas', createTree(1_000, 4)],
  ['500 ideas, 250 references', withReferences(createTree(500, 4))],
  ['500 ideas in 500 levels', createTree(500, 1)],
] as const;

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

test('editor', async ({ page, browser, browserName }) => {
  test.setTimeout(120_000);
  const rows: Record<string, Record<string, string>> = {};
  for (const [name, data] of TREES) {
    await open(page);
    const measured = await page.evaluate(
      async ([json, repetitions]) => {
        const { fixture } = window;
        /** Time until the browser has shown the result, including the wait for its next frame. */
        const time = async (action: () => void) => {
          const start = performance.now();
          action();
          await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
          return performance.now() - start;
        };
        const repeat = async (action: (i: number) => void) => {
          const times: number[] = [];
          for (let i = 0; i < repetitions; i += 1) times.push(await time(() => action(i)));
          return times;
        };
        window.editor.dispose();
        window.session = fixture.open(JSON.parse(json) as DocumentData);
        const { session } = window;
        const show = await repeat(() => {
          window.editor.dispose();
          window.editor = fixture.edit('#one', session);
        });
        const { view } = window.editor;
        const edit = await repeat((i) => {
          const changes = { title: `Changed ${i}` };
          session.execute({ type: 'update-node', nodeId: 'n1', changes });
        });
        const collapse = await repeat((i) => view.setCollapsed('n1', i % 2 === 0));
        view.setCollapsed('n1', false);
        const move = (i: number) => view.setCamera({ ...view.camera, x: view.camera.x + i });
        const pan = await repeat(move);
        // Zoomed in, because the map is hidden while everything is in view. The same steps with and
        // without it tell what it costs.
        const rename = (i: number) => {
          const changes = { title: `Changed again ${i}` };
          session.execute({ type: 'update-node', nodeId: 'n1', changes });
        };
        view.setCamera({ x: 0, y: 0, scale: 2 });
        const zoomedPan = await repeat(move);
        const zoomedEdit = await repeat(rename);
        window.editor.setMapShown(true);
        const mapPan = await repeat(move);
        const mapEdit = await repeat((i) => rename(i + repetitions));
        if (document.querySelector<HTMLElement>('.bt-map')?.hidden !== false) {
          throw new Error('The map is hidden, so its times would mean nothing.');
        }
        window.editor.setMapShown(false);
        return { show, edit, collapse, pan, zoomedPan, mapPan, zoomedEdit, mapEdit };
      },
      [JSON.stringify(data), REPETITIONS] as const,
    );

    await page.evaluate(() => {
      window.editor.view.setCamera({ x: 20, y: 200, scale: 0.5 });
      // Around the root, where nodes are visible at this scale for every tree.
      window.editor.show({ nodeId: 'n1' });
      const drag: number[] = [];
      Object.assign(window, { drag });
      // From the time stamp of the input, because browsers deliver moves right before a frame.
      const onMove = ({ timeStamp }: Event) => {
        requestAnimationFrame(() => setTimeout(() => drag.push(performance.now() - timeStamp)));
      };
      document.addEventListener('pointermove', onMove, { capture: true });
    });
    await drawn(page);
    const from = await centerOf(node(page, 'n1'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= REPETITIONS; i += 1) {
      await page.mouse.move(from.x + 4 * i, from.y + 3 * i);
      await drawn(page);
    }
    // Otherwise the times would mean nothing.
    await expect(page.locator('.bt-dragging .bt-dragged')).not.toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    const drag = await page.evaluate(() => (window as unknown as { drag: number[] }).drag);
    const rounded = Object.entries({ ...measured, drag }).map(([key, values]) => [
      key,
      `${Math.round(median(values) ?? NaN)}`,
    ]);
    rows[name] = Object.fromEntries(rounded) as Record<string, string>;
  }
  console.log(`\n${browserName} ${browser.version()}, ${cpus()[0]?.model ?? 'unknown processor'}`);
  console.log(`Median of ${REPETITIONS} in ms, including the wait for the next frame`);
  console.table(rows);
});
