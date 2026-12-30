import type { Locator, Page } from '@playwright/test';
import type { DocumentData, DocumentSession, IdeaNode } from '../../src/core/index.ts';
import type { Editor } from '../../src/editor/index.ts';
import type {} from './fixture/main.ts';

declare global {
  interface Window {
    session: DocumentSession;
    editor: Editor;
  }
}

/** Builds document data; the first key is the root and each title equals its ID unless given. */
export function tree(children: Record<string, string[]>, titles: Record<string, string> = {}) {
  const nodes: Record<string, IdeaNode> = {};
  for (const id of new Set([...Object.keys(children), ...Object.values(children).flat()])) {
    nodes[id] = { id, title: titles[id] ?? id, children: children[id] ?? [] };
  }
  return { documentId: 'doc', rootId: Object.keys(children)[0], nodes } as DocumentData;
}

export const SAMPLE = tree({ root: ['a', 'b', 'c'], a: ['a1', 'a2', 'a3'], b: ['b1'] });

export async function open(page: Page, data = SAMPLE) {
  await page.goto('');
  await page.waitForFunction(() => 'fixture' in window);
  // As text, because the recursive JSON types are too deep for the types of `evaluate`.
  await page.evaluate(async (json) => {
    window.session = window.fixture.open(JSON.parse(json) as DocumentData);
    window.editor = window.fixture.edit('#one', window.session);
    await window.fixture.drawn();
  }, JSON.stringify(data));
}

export const drawn = (page: Page) => page.evaluate(() => window.fixture.drawn());
export const nodeIn = (host: Locator, id: string) => host.locator(`[data-node-id="${id}"]`);
export const node = (page: Page, id: string) => nodeIn(page.locator('#one'), id);
export const camera = (page: Page) => page.evaluate(() => window.editor.view.camera);

export async function centerOf(locator: Locator) {
  const box = await locator.locator('.bt-box').boundingBox();
  if (!box) throw new Error('The node is not visible.');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export const shownIds = (page: Page) =>
  page
    .locator('#one [data-node-id]')
    .evaluateAll((nodes) => nodes.map((item) => item.getAttribute('data-node-id')));

/** The document as text, for example `root(a(a1 a2) b)`. */
export const outline = (page: Page) =>
  page.evaluate(() => {
    const { document } = window.session;
    const describe = (id: string): string => {
      const { title, children } = document.get(id) ?? { title: '?', children: [] };
      return title + (children.length ? `(${children.map(describe).join(' ')})` : '');
    };
    return describe(document.rootId);
  });

export const selected = (page: Page) =>
  page.evaluate(() =>
    window.editor.view.selectedIds.map((id) => window.session.document.get(id)?.title),
  );
