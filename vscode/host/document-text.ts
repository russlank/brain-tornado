import { Range, workspace, WorkspaceEdit, type TextDocument } from 'vscode';
import { differenceOf } from './difference.ts';

/** The text of a document as one diagram has it. Line breaks count as \n, as the diagram writes them. */
export class DocumentText {
  readonly #document: TextDocument;
  /** What the diagram shows. */
  #shown: string | undefined;

  constructor(document: TextDocument) {
    this.#document = document;
  }

  get isShown(): boolean {
    return this.#shown === this.#current;
  }

  /** The text that the diagram has to show from now on. */
  show(): string {
    return (this.#shown = this.#current);
  }

  /** Takes over what the user has done in the diagram, as one undo step. False when it is refused. */
  async replace(text: string): Promise<boolean> {
    this.#shown = text;
    const before = this.#document.getText();
    const isWindows = before.includes('\r\n');
    const after = isWindows ? text.replaceAll('\n', '\r\n') : text;
    if (before === after) return true;
    // Only the part that differs, so that a text editor beside the diagram keeps its place.
    const { start, end, replacement } = differenceOf(before, after);
    const range = new Range(this.#document.positionAt(start), this.#document.positionAt(end));
    const edit = new WorkspaceEdit();
    edit.replace(this.#document.uri, range, replacement);
    return workspace.applyEdit(edit);
  }

  get #current(): string {
    return this.#document.getText().replaceAll('\r\n', '\n');
  }
}
