import type { DocumentEvent } from '../core/index.ts';
import type { Editor } from '../editor/index.ts';
import { jsonCodec } from '../formats/index.ts';
import { count, factsOf } from './document-facts.ts';
import { IDENTITY } from './identity.ts';

/**
 * Shows what the engine knows about the document. The values are only collected while the panel is
 * open, because some of them take time in a large document.
 */
export class DetailsPanel {
  readonly #panel: HTMLElement;
  readonly #list: HTMLElement;
  readonly #editor: Editor;
  readonly #recoveryTime: () => Date | undefined;
  #lastEvent: { readonly event: DocumentEvent; readonly time: Date } | undefined;

  /** `recoveryTime` tells when the unsaved work was last stored on this device. */
  constructor(
    panel: HTMLElement,
    list: HTMLElement,
    editor: Editor,
    recoveryTime: () => Date | undefined,
  ) {
    this.#panel = panel;
    this.#list = list;
    this.#editor = editor;
    this.#recoveryTime = recoveryTime;
    panel.addEventListener('beforetoggle', (event) => {
      if (event.newState === 'open') this.#show();
    });
    editor.session.subscribe((event) => {
      this.#lastEvent = { event, time: new Date() };
      this.update();
    });
    editor.view.subscribe((change) => {
      if (change !== 'camera') this.update();
    });
  }

  /** Call it when a value has changed that neither the session nor the view reports. */
  update(): void {
    if (this.#panel.matches(':popover-open')) this.#show();
  }

  #show(): void {
    this.#list.replaceChildren(
      ...this.#collect().flatMap(([name, value]) => {
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = name;
        description.textContent = value;
        return [term, description];
      }),
    );
  }

  #collect(): [name: string, value: string][] {
    const { session, view } = this.#editor;
    const facts = factsOf(session.document);
    const encoded = jsonCodec.encode(session.document);
    const storedAt = this.#recoveryTime();
    return [
      ['Ideas', `${facts.ideas.toLocaleString('en')}, ${this.#countVisible()} shown`],
      ['Levels', `${facts.levels}`],
      ['With notes', `${facts.withNotes}`],
      ['Selected', `${view.selectedIds.length}`],
      ['File size', encoded.ok ? formatSize(new Blob([encoded.text]).size) : 'Unknown'],
      ['Document ID', session.document.documentId],
      ['Revision', `${session.revision}`],
      ['Last change', this.#describeLastEvent()],
      ['Undo', session.canUndo ? (session.undoLabel ?? 'Edit') : 'Nothing'],
      ['Redo', session.canRedo ? (session.redoLabel ?? 'Edit') : 'Nothing'],
      [
        'Recovery copy',
        storedAt ? `Stored on this device at ${storedAt.toLocaleTimeString()}` : 'None',
      ],
      ['Version', `BrainTornado ${IDENTITY}`],
    ];
  }

  #countVisible(): string {
    const { view } = this.#editor;
    const waiting = [view.document.rootId];
    let visible = 0;
    for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
      visible += 1;
      for (const child of view.visibleChildrenOf(id)) waiting.push(child);
    }
    return visible.toLocaleString('en');
  }

  #describeLastEvent(): string {
    if (!this.#lastEvent) return 'None';
    const { event, time } = this.#lastEvent;
    const at = time.toLocaleTimeString();
    if (event.type === 'load') return `Opened at ${at}`;
    const label = event.label ?? 'Edit';
    const name = { edit: label, undo: `Undo “${label}”`, redo: `Redo “${label}”` }[event.type];
    return `${name}, ${count(event.changes.length, 'idea')} changed, at ${at}`;
  }
}

function formatSize(bytes: number): string {
  return bytes < 1_000
    ? `${bytes} bytes`
    : `${(bytes / 1_000).toLocaleString('en', { maximumFractionDigits: 1 })} kB`;
}
