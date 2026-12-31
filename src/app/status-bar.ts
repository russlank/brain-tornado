import { displayTitle, type Arrows, type NodeId } from '../core/index.ts';
import type { Editor } from '../editor/index.ts';
import { count, factsOf } from './document-facts.ts';

export interface StatusElements {
  readonly path: HTMLElement;
  readonly facts: HTMLElement;
  readonly zoom: HTMLElement;
}

const ARROW_SIGNS: Readonly<Record<Arrows, string>> = { none: '–', end: '→', both: '↔' };

/** Tells where the active idea is, how large the document is and how far it is zoomed. */
export class StatusBar {
  readonly #elements: StatusElements;
  readonly #editor: Editor;
  readonly #stale = new Set<'path' | 'facts' | 'zoom'>(['path', 'facts', 'zoom']);
  #isScheduled = false;

  constructor(elements: StatusElements, editor: Editor) {
    this.#elements = elements;
    this.#editor = editor;
    editor.session.subscribe(() => this.#update('path', 'facts'));
    editor.view.subscribe((change) => {
      if (change === 'camera') this.#update('zoom');
      if (change === 'selection') this.#update('path');
    });
    this.#update();
  }

  /** Once for all changes that one action makes. */
  #update(...parts: ('path' | 'facts' | 'zoom')[]): void {
    for (const part of parts) this.#stale.add(part);
    if (this.#isScheduled) return;
    this.#isScheduled = true;
    queueMicrotask(() => {
      this.#isScheduled = false;
      if (this.#stale.has('path')) this.#showPath();
      if (this.#stale.has('facts')) this.#showFacts();
      if (this.#stale.has('zoom')) this.#showZoom();
      this.#stale.clear();
    });
  }

  #showPath(): void {
    const { session, view } = this.#editor;
    const { activeId, selectedIds, selectedReference } = view;
    const titleOf = (id: NodeId) => displayTitle(session.document.get(id)?.title);
    const { path } = this.#elements;
    if (selectedReference) {
      const { fromId, toId, arrows, label } = selectedReference;
      const ends = `${titleOf(fromId)} ${ARROW_SIGNS[arrows]} ${titleOf(toId)}`;
      path.textContent = label === undefined ? ends : `${ends}: ${label}`;
    } else if (activeId === undefined) {
      path.textContent = 'Nothing selected';
    } else if (selectedIds.length > 1) {
      path.textContent = `${selectedIds.length} ideas selected`;
    } else {
      const ids = [activeId, ...session.document.ancestorsOf(activeId)].reverse();
      path.textContent = ids.map(titleOf).join(' › ');
    }
  }

  #showFacts(): void {
    const { ideas, levels } = factsOf(this.#editor.session.document);
    this.#elements.facts.textContent = `${count(ideas, 'idea')} · ${count(levels, 'level')}`;
  }

  #showZoom(): void {
    this.#elements.zoom.textContent = `${Math.round(this.#editor.view.camera.scale * 100)} %`;
  }
}
