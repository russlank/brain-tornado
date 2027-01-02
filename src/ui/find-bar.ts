import { findText, type DocumentItem } from '../core/index.ts';
import type { Editor } from '../editor/index.ts';
import type { Command } from './commands.ts';

export interface FindBarElements {
  readonly bar: HTMLElement;
  readonly field: HTMLInputElement;
  readonly result: HTMLElement;
}

/**
 * Finds titles, notes and labels of references in a bar above the diagram. Nothing moves while the
 * text is being typed; Enter and Shift+Enter go through the matches. Escape closes the bar and keeps
 * the text, so that the search can go on later.
 */
export class FindBar {
  readonly #elements: FindBarElements;
  readonly #editor: Editor;

  constructor(elements: FindBarElements, editor: Editor) {
    this.#elements = elements;
    this.#editor = editor;
    const { bar, field } = elements;
    field.addEventListener('input', () => this.#showResult());
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      this.goTo(event.shiftKey ? -1 : 1);
    });
    bar.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      this.close();
    });
    editor.session.subscribe(() => this.#showResult());
    editor.view.subscribe((change) => {
      if (change === 'selection') this.#showResult();
    });
  }

  get commands() {
    return {
      find: { label: 'Find', keys: [{ key: 'f', mod: true }], run: () => this.open() },
      'find-next': {
        label: 'Next match',
        keys: [
          { key: 'F3', repeat: true },
          { key: 'g', mod: true, repeat: true },
        ],
        run: () => this.goTo(1),
      },
      'find-previous': {
        label: 'Previous match',
        keys: [
          { key: 'F3', shift: true, repeat: true },
          { key: 'g', mod: true, shift: true, repeat: true },
        ],
        run: () => this.goTo(-1),
      },
    } satisfies Record<string, Command>;
  }

  open(): void {
    const { bar, field } = this.#elements;
    bar.hidden = false;
    this.#showResult();
    field.focus();
    field.select();
  }

  close(): void {
    this.#elements.bar.hidden = true;
    this.#editor.focus();
  }

  /** Goes on from the selected idea or reference, and from the last match to the first one. */
  goTo(step: 1 | -1): void {
    if (this.#text === '') return this.open();
    const matches = this.#findMatches();
    const current = this.#positionIn(matches);
    const start = current < 0 && step < 0 ? 0 : current;
    const next = matches[(start + step + matches.length) % matches.length];
    if (next !== undefined) this.#editor.show(next);
  }

  get #text(): string {
    return this.#elements.field.value.trim();
  }

  #showResult(): void {
    const { bar, result } = this.#elements;
    // A search takes time in a large document, so a closed bar does not follow the changes.
    if (bar.hidden) return;
    const matches = this.#findMatches();
    const position = this.#positionIn(matches) + 1;
    result.textContent =
      this.#text === ''
        ? ''
        : position > 0
          ? `${position} of ${matches.length}`
          : `${matches.length} found`;
  }

  #findMatches(): readonly DocumentItem[] {
    return findText(this.#editor.session.document, this.#elements.field.value);
  }

  /** The index of the match that is selected, or -1. */
  #positionIn(matches: readonly DocumentItem[]): number {
    const { activeId, selectedReference } = this.#editor.view;
    return matches.findIndex((match) =>
      'nodeId' in match
        ? match.nodeId === activeId
        : match.fromId === selectedReference?.fromId && match.toId === selectedReference.toId,
    );
  }
}
