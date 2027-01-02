import {
  findItems,
  ideasOf,
  readQuery,
  tagsInUse,
  type DocumentItem,
  type Query,
} from '../core/index.ts';
import type { Editor } from '../editor/index.ts';
import type { Command } from './commands.ts';
import { count } from './document-facts.ts';

export interface FindBarElements {
  readonly bar: HTMLElement;
  readonly field: HTMLInputElement;
  /** What the field suggests. */
  readonly tags: HTMLDataListElement;
  readonly result: HTMLElement;
  /** Switches that show whether they are on with `aria-pressed`. */
  readonly notes: HTMLButtonElement;
  readonly filter: HTMLButtonElement;
}

/**
 * Finds ideas and labels of references in a bar above the diagram. Nothing moves while the text is
 * being typed; Enter and Shift+Enter go through the matches. Escape closes the bar and keeps the
 * text, so that the search can go on later.
 *
 * The bar can also filter: the diagram then shows only the matches and the way to them. A filter
 * lasts as long as the bar is open, so nobody can forget that there is one.
 */
export class FindBar {
  readonly #elements: FindBarElements;
  readonly #editor: Editor;
  #isFiltering = false;

  constructor(elements: FindBarElements, editor: Editor) {
    this.#elements = elements;
    this.#editor = editor;
    const { bar, field, notes, filter } = elements;
    field.addEventListener('input', () => this.#search());
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      this.goTo(event.shiftKey ? -1 : 1);
      // All matches are in view now, so the next keys are for the ideas.
      if (this.#isFiltering && this.#text !== '') this.#editor.focus();
    });
    notes.addEventListener('click', () => {
      setPressed(notes, !isPressed(notes));
      this.#search();
    });
    filter.addEventListener('click', () => this.#setFiltering(!this.#isFiltering));
    bar.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      this.close();
    });
    editor.session.subscribe((event) => {
      if (event.type === 'load') this.#setFiltering(false);
      else this.#showResult();
    });
    editor.view.subscribe((change) => {
      if (change === 'selection' || change === 'collapse') this.#showResult();
    });
  }

  get commands() {
    return {
      find: { label: 'Find', keys: [{ key: 'f', mod: true }], run: () => this.open() },
      filter: {
        label: 'Show only what is found',
        keys: [{ key: 'l', mod: true, shift: true }],
        run: () => {
          const isOn = this.#isFiltering;
          this.open();
          this.#setFiltering(!isOn);
        },
      },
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

  /** Also shows everything again. */
  close(): void {
    this.#setFiltering(false);
    this.#elements.bar.hidden = true;
    this.#editor.focus();
  }

  /** Shows only the ideas with this tag. */
  filterByTag(tag: string): void {
    const { bar, field, notes } = this.#elements;
    bar.hidden = false;
    field.value = tag;
    // The tag may be only in notes, and nothing would be left.
    setPressed(notes, true);
    this.#setFiltering(true);
    this.#editor.focus();
  }

  /** Goes on from the selected idea or reference, and from the last match to the first one. */
  goTo(step: 1 | -1): void {
    if (this.#text === '') return this.open();
    const matches = this.#find(this.#query);
    const current = this.#positionIn(matches);
    const start = current < 0 && step < 0 ? 0 : current;
    const next = matches[(start + step + matches.length) % matches.length];
    if (next !== undefined) this.#editor.show(next);
  }

  get #text(): string {
    return this.#elements.field.value.trim();
  }

  get #query(): Query {
    return readQuery(this.#elements.field.value);
  }

  get #options() {
    return { notes: isPressed(this.#elements.notes) };
  }

  #setFiltering(isOn: boolean): void {
    this.#isFiltering = isOn;
    setPressed(this.#elements.filter, isOn);
    this.#search();
  }

  /** Follows what the user has changed in the bar. */
  #search(): void {
    const query = this.#query;
    const options = this.#options;
    if (!this.#isFiltering || query.isEmpty) this.#editor.view.setFilter();
    // An expression that is not complete yet leaves the diagram as it is.
    else if (query.problem === undefined) {
      this.#editor.view.setFilter((document) => ideasOf(findItems(document, query, options)));
    }
    this.#suggestTags();
    this.#showResult();
  }

  #showResult(): void {
    const { bar, field, result } = this.#elements;
    // A search takes time in a large document, so a closed bar does not follow the changes.
    if (bar.hidden) return;
    const query = this.#query;
    field.setAttribute('aria-invalid', String(query.problem !== undefined));
    result.textContent = query.problem ?? (query.isEmpty ? '' : this.#describe(this.#find(query)));
  }

  #describe(matches: readonly DocumentItem[]): string {
    const { view, session } = this.#editor;
    if (view.isFiltered) {
      const all = session.document.size;
      const shown = all - view.hiddenCountOf(session.document.rootId);
      return `${matches.length} found, ${shown} of ${count(all, 'idea')} shown`;
    }
    const position = this.#positionIn(matches) + 1;
    return position > 0 ? `${position} of ${matches.length}` : `${matches.length} found`;
  }

  /** The browser compares suggestions with the whole text, so each one begins with what is there. */
  #suggestTags(): void {
    const { field, tags } = this.#elements;
    const [, before = '', begun] = /^((?:.*\s)?-?)(#\S*)$/.exec(field.value) ?? [];
    const suggested =
      begun === undefined ? [] : tagsInUse(this.#editor.session.document, this.#options);
    tags.replaceChildren(...suggested.map((tag) => new Option('', before + tag)));
  }

  #find(query: Query): readonly DocumentItem[] {
    return findItems(this.#editor.session.document, query, this.#options);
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

function isPressed(button: HTMLElement): boolean {
  return button.getAttribute('aria-pressed') === 'true';
}

function setPressed(button: HTMLElement, pressed: boolean): void {
  button.setAttribute('aria-pressed', String(pressed));
}
