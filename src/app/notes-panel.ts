import {
  createSession,
  type DocumentSnapshot,
  type NodeId,
  type OperationError,
  type SingleCommand,
} from '../core/index.ts';
import type { Editor } from '../editor/index.ts';

export interface NotesElements {
  readonly panel: HTMLElement;
  readonly field: HTMLTextAreaElement;
  /** The buttons that open and close the panel. */
  readonly toggles: Iterable<HTMLElement>;
}

/**
 * Edits the notes of the active idea in a panel beside the diagram. Leaving the field or selecting
 * another idea commits the text as one undo step; Escape restores it and returns to the diagram.
 */
export class NotesPanel {
  readonly #elements: NotesElements;
  readonly #field: HTMLTextAreaElement;
  readonly #editor: Editor;
  readonly #onRejected: (error: OperationError) => void;
  /** The idea that the text belongs to, and its notes when they were shown. */
  #nodeId: NodeId | undefined;
  #shown = '';

  constructor(
    elements: NotesElements,
    editor: Editor,
    onRejected: (error: OperationError) => void,
    /** Text was typed or given up, which is not a change of the document yet. */
    onDraftChange: () => void,
  ) {
    const { field } = elements;
    this.#elements = elements;
    this.#field = field;
    this.#editor = editor;
    this.#onRejected = onRejected;
    field.addEventListener('change', () => this.commit());
    field.addEventListener('input', onDraftChange);
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      field.value = this.#shown;
      onDraftChange();
      editor.focus();
    });
    editor.session.subscribe(({ type }) => {
      // Text that belongs to a replaced document has no place to go.
      if (type === 'load') this.#show();
      else this.#update();
    });
    editor.view.subscribe((change) => {
      if (change === 'selection') this.#update();
    });
    this.#show();
  }

  /** Shows the notes of the active idea, ready to type. */
  open(): void {
    this.#setOpen(true);
    // On a touch screen, a keyboard would cover the notes that are to be read.
    const isForReading = matchMedia('(pointer: coarse)').matches && this.#field.value !== '';
    if (!isForReading) this.#field.focus();
  }

  /** Stays open when the text was refused. */
  close(): void {
    if (!this.commit()) return;
    this.#setOpen(false);
    this.#editor.focus();
  }

  toggle(): void {
    if (this.#elements.panel.hidden) this.open();
    else this.close();
  }

  #setOpen(open: boolean): void {
    this.#elements.panel.hidden = !open;
    for (const toggle of this.#elements.toggles) {
      toggle.setAttribute('aria-pressed', String(open));
    }
  }

  /** Applies the text that is being typed. Returns false when it was refused; it then stays. */
  commit(): boolean {
    const { session } = this.#editor;
    const command = this.#draftCommand;
    if (!command) return true;
    const previous = this.#shown;
    // Before the edit, whose event would otherwise find a draft and commit it again.
    this.#shown = this.#field.value;
    const result = session.execute(command, { label: 'Edit notes' });
    if (result.ok) return true;
    this.#shown = previous;
    this.#onRejected(result.error);
    return false;
  }

  /** The document as it would be after `commit`; the same object as in the session without a draft. */
  get documentWithDraft(): DocumentSnapshot {
    const { document } = this.#editor.session;
    const command = this.#draftCommand;
    if (!command) return document;
    const copy = createSession(document.toData());
    return copy.ok && copy.session.execute(command).ok ? copy.session.document : document;
  }

  /** Undefined when there is no draft, or when its idea is gone. */
  get #draftCommand(): SingleCommand | undefined {
    const nodeId = this.#nodeId;
    if (!this.#hasDraft || nodeId === undefined) return undefined;
    if (!this.#editor.session.document.get(nodeId)) return undefined;
    return { type: 'update-node', nodeId, changes: { notes: this.#field.value || null } };
  }

  get #hasDraft(): boolean {
    return this.#field.value !== this.#shown;
  }

  /** Follows the selection and the document, but never discards text that is being typed. */
  #update(): void {
    const { view } = this.#editor;
    if (this.#hasDraft) {
      if (view.activeId === this.#nodeId) return;
      if (!this.commit()) {
        // The text can only be corrected where it belongs.
        if (this.#nodeId !== undefined) view.select(this.#nodeId);
        return;
      }
    }
    this.#show();
  }

  #show(): void {
    const { session, view } = this.#editor;
    this.#nodeId = view.activeId;
    const node = this.#nodeId === undefined ? undefined : session.document.get(this.#nodeId);
    this.#field.value = node?.notes ?? '';
    // Read back, because the field normalizes line breaks.
    this.#shown = this.#field.value;
    this.#field.disabled = node === undefined;
    this.#field.placeholder = node ? 'Write notes for this idea' : 'Select an idea';
  }
}
