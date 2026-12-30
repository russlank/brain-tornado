import { findNodes } from '../core/index.ts';
import type { Editor } from '../editor/index.ts';

/**
 * Finds ideas from a search field. Enter goes to the next match and Shift+Enter to the previous one,
 * so nothing moves while the text is being typed. Escape returns to the diagram.
 */
export class SearchBox {
  readonly #field: HTMLInputElement;
  readonly #result: HTMLElement;
  readonly #editor: Editor;

  constructor(field: HTMLInputElement, result: HTMLElement, editor: Editor) {
    this.#field = field;
    this.#result = result;
    this.#editor = editor;
    field.addEventListener('input', () => this.#showResult());
    field.addEventListener('keydown', (event) => this.#onKeyDown(event));
    editor.session.subscribe(() => this.#showResult());
    editor.view.subscribe((change) => {
      if (change === 'selection') this.#showResult();
    });
  }

  focus(): void {
    this.#field.focus();
    this.#field.select();
  }

  #onKeyDown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.#goTo(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.#field.value = '';
      this.#showResult();
      this.#editor.focus();
    }
  }

  /** Goes on from the active idea, and from the last match to the first one. */
  #goTo(step: 1 | -1): void {
    const matches = this.#findMatches();
    const { activeId } = this.#editor.view;
    const current = activeId === undefined ? -1 : matches.indexOf(activeId);
    const start = current < 0 && step < 0 ? 0 : current;
    const next = matches[(start + step + matches.length) % matches.length];
    if (next !== undefined) this.#editor.show(next);
  }

  #showResult(): void {
    const matches = this.#findMatches();
    const { activeId } = this.#editor.view;
    const position = activeId === undefined ? 0 : matches.indexOf(activeId) + 1;
    this.#result.textContent =
      this.#field.value.trim() === ''
        ? ''
        : position > 0
          ? `${position} of ${matches.length}`
          : `${matches.length} found`;
  }

  #findMatches() {
    return findNodes(this.#editor.session.document, this.#field.value);
  }
}
