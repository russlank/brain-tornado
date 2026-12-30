import type { NodeId, OperationError } from '../core/index.ts';
import type { Editor } from '../editor/index.ts';

/**
 * Edits the notes of the active idea in a text field of the page. Leaving the field or selecting
 * another idea commits the text as one undo step; Escape restores it and returns to the diagram.
 */
export class NotesPanel {
  readonly #field: HTMLTextAreaElement;
  readonly #editor: Editor;
  readonly #onRejected: (error: OperationError) => void;
  /** The idea that the text belongs to, and its notes when they were shown. */
  #nodeId: NodeId | undefined;
  #shown = '';

  constructor(
    field: HTMLTextAreaElement,
    editor: Editor,
    onRejected: (error: OperationError) => void,
  ) {
    this.#field = field;
    this.#editor = editor;
    this.#onRejected = onRejected;
    field.addEventListener('change', () => this.commit());
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      field.value = this.#shown;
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

  /** Applies the text that is being typed. Returns false when it was refused; it then stays. */
  commit(): boolean {
    const { session } = this.#editor;
    const nodeId = this.#nodeId;
    if (!this.#hasDraft || nodeId === undefined || !session.document.get(nodeId)) return true;
    const notes = this.#field.value;
    const previous = this.#shown;
    // Before the edit, whose event would otherwise find a draft and commit it again.
    this.#shown = notes;
    const command = { type: 'update-node', nodeId, changes: { notes: notes || null } } as const;
    const result = session.execute(command, { label: 'Edit notes' });
    if (result.ok) return true;
    this.#shown = previous;
    this.#onRejected(result.error);
    return false;
  }

  get #hasDraft(): boolean {
    return this.#field.value !== this.#shown;
  }

  /** Follows the selection and the document, but never discards text that is being typed. */
  #update(): void {
    const { activeId } = this.#editor.view;
    if (this.#hasDraft) {
      if (activeId === this.#nodeId) return;
      this.commit();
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
