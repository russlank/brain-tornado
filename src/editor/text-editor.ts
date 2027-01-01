import type { DocumentItem } from '../core/index.ts';
import type { Rect } from '../geometry/index.ts';

export interface TextEdit {
  /** The idea that has the title, or the reference that has the label. */
  readonly owner: DocumentItem;
  /** Name of the field. */
  readonly name: string;
  readonly text: string;
  /**
   * Applies the text; only called when the user has changed it. Returns false when it was refused;
   * the text then stays open.
   */
  commit(text: string): boolean;
  cancel(): void;
}

export interface TextFont {
  readonly size: number;
  readonly lineHeight: number;
  readonly family: string;
}

/** Below this scale the text of the diagram is too small to edit comfortably. */
const MIN_EDIT_SCALE = 0.85;
const MIN_WIDTH = 160;
/** Safari on phones enlarges the page for a field with smaller letters. */
const MIN_TOUCH_FONT = 16;
/** Between the field and the edges of a small screen. */
const TOUCH_MARGIN = 8;

/**
 * Edits one title or label in a normal text field above the diagram, so that selection, clipboard,
 * spelling and input methods work as usual. Enter, Tab and leaving the field commit, Shift+Enter
 * adds a line and Escape cancels.
 */
export class TextEditor {
  readonly #host: HTMLElement;
  readonly #font: TextFont;
  /** Called when a key ended the edit, so that the focus can go back to the diagram. */
  readonly #onKeyboardEnd: () => void;
  /** The last key was Shift+Enter. */
  #breakIsWanted = false;
  #current:
    | {
        readonly edit: TextEdit;
        readonly field: HTMLTextAreaElement;
        /** The text as the field shows it, which may have other line breaks than the document. */
        readonly shown: string;
      }
    | undefined;

  constructor(host: HTMLElement, font: TextFont, onKeyboardEnd: () => void) {
    this.#host = host;
    this.#font = font;
    this.#onKeyboardEnd = onKeyboardEnd;
  }

  /** Undefined while nothing is edited. */
  get owner(): DocumentItem | undefined {
    return this.#current?.edit.owner;
  }

  open(edit: TextEdit): void {
    if (!this.commit()) return;
    const field = document.createElement('textarea');
    field.className = 'bt-text-editor';
    field.setAttribute('aria-label', edit.name);
    field.rows = 1;
    field.enterKeyHint = 'done';
    field.value = edit.text;
    Object.assign(field.style, {
      position: 'absolute',
      boxSizing: 'border-box',
      margin: '0',
      resize: 'none',
      overflow: 'hidden',
      textAlign: 'center',
      fontFamily: this.#font.family,
      color: 'CanvasText',
      background: 'Canvas',
      border: '2px solid Highlight',
      borderRadius: '8px',
      outline: 'none',
    });
    field.addEventListener('keydown', (event) => this.#onKeyDown(event));
    field.addEventListener('beforeinput', (event) => this.#onBeforeInput(event));
    field.addEventListener('input', () => this.#fitHeight());
    field.addEventListener('blur', () => {
      // The field stays the active element when only the browser window loses the focus.
      if (document.activeElement !== field) this.commit();
    });
    this.#current = { edit, field, shown: field.value };
    this.#host.append(field);
    field.focus({ preventScroll: true });
    field.select();
  }

  /** Puts the field over a text, given its box on the screen and the scale of the diagram. */
  place(box: Rect, scale: number): void {
    const field = this.#current?.field;
    if (!field) return;
    const isTouch = matchMedia('(pointer: coarse)').matches;
    const minScale = isTouch ? MIN_TOUCH_FONT / this.#font.size : MIN_EDIT_SCALE;
    const textScale = Math.max(minScale, scale);
    let width = Math.max(MIN_WIDTH, box.width, (box.width / scale) * textScale) + 8;
    let left = box.x + (box.width - width) / 2;
    if (isTouch) {
      const available = this.#host.clientWidth - 2 * TOUCH_MARGIN;
      width = Math.min(width, available);
      left = Math.min(Math.max(TOUCH_MARGIN, left), TOUCH_MARGIN + available - width);
    }
    Object.assign(field.style, {
      left: `${left}px`,
      top: `${box.y - 2}px`,
      width: `${width}px`,
      minHeight: `${box.height + 4}px`,
      padding: `${6 * textScale}px ${8 * textScale}px`,
      fontSize: `${this.#font.size * textScale}px`,
      lineHeight: `${this.#font.lineHeight * textScale}px`,
    });
    this.#fitHeight();
  }

  /**
   * Ends the edit and keeps the text. Returns false when the text was refused. A text that was not
   * touched is not written, because someone else may have changed it meanwhile.
   */
  commit(): boolean {
    if (!this.#current) return true;
    const { edit, field, shown } = this.#current;
    if (field.value === shown) {
      this.cancel();
      return true;
    }
    if (!edit.commit(field.value)) return false;
    this.close();
    return true;
  }

  /** Ends the edit and gives the text up. */
  cancel(): void {
    const edit = this.#current?.edit;
    this.close();
    edit?.cancel();
  }

  /** Removes the field without calling the edit, for example because its owner is gone. */
  close(): void {
    const field = this.#current?.field;
    // First, because removing the field makes it lose the focus, which would commit again.
    this.#current = undefined;
    field?.remove();
  }

  /** Some keyboards on a screen do not tell which key was pressed, only that a line should end. */
  #onBeforeInput(event: InputEvent): void {
    const isBreak = ['insertLineBreak', 'insertParagraph'].includes(event.inputType);
    if (!isBreak || this.#breakIsWanted || event.isComposing) return;
    event.preventDefault();
    if (this.commit()) this.#onKeyboardEnd();
  }

  #onKeyDown(event: KeyboardEvent): void {
    this.#breakIsWanted = event.key === 'Enter' && event.shiftKey;
    // Enter and Escape also confirm or reject a word in an input method. Safari ends the
    // composition before it reports that key, and marks the key only with the code 229.
    if (event.isComposing || event.keyCode === 229) return;
    const ends = event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey);
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      this.#onKeyboardEnd();
    } else if (ends) {
      event.preventDefault();
      if (!event.repeat && this.commit()) this.#onKeyboardEnd();
    }
  }

  #fitHeight(): void {
    const field = this.#current?.field;
    if (!field) return;
    field.style.height = 'auto';
    // The scroll height does not include the border.
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
  }
}
