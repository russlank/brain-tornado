import { createDocument, createSession, type DocumentSnapshot } from '../../src/core/index.ts';
import type { Editor } from '../../src/editor/index.ts';
import { jsonCodec } from '../../src/formats/index.ts';
import { changesBetween } from './changes-between.ts';

/** Marks changes that come from the text, so that they are not sent back. */
const FROM_TEXT = 'text';

export interface TextLinkHandler {
  /** The user has changed the document, which has this text now. */
  onEdit(text: string): void;
  /** Why the text is not a document, or undefined when it is one again. */
  onProblem(reason: string | undefined): void;
}

/** Keeps a diagram and the text of a file the same, in both directions. */
export class TextLink {
  readonly #editor: Editor;
  readonly #handler: TextLinkHandler;
  /** The text of the document when both were the same. The file itself may be formatted differently. */
  #sent = '';
  /** The document without an idea that was just added and has no title yet. */
  #settled: DocumentSnapshot;
  #hasDocument = false;

  constructor(editor: Editor, handler: TextLinkHandler) {
    this.#editor = editor;
    this.#handler = handler;
    const { session } = editor;
    this.#settled = session.document;
    session.subscribe(({ origin, document, previousDocument }) => {
      if (origin === FROM_TEXT) return;
      // The editor opens the text field for the title only after it has added the idea.
      queueMicrotask(() => {
        this.#settled = editor.isEditingText ? previousDocument : document;
        this.sendEdits();
      });
    });
  }

  /** Happens by itself after every edit, but a little later. */
  sendEdits(): void {
    const { isEditingText, session } = this.#editor;
    const text = textOf(isEditingText ? this.#settled : session.document);
    if (!this.#hasDocument || text === this.#sent) return;
    this.#sent = text;
    this.#handler.onEdit(text);
  }

  /** Shows a text that was changed elsewhere, or taken back. An empty file becomes a new document. */
  receive(text: string, name: string): void {
    const document = text.trim() === '' ? emptyDocument(name) : this.#read(text);
    if (!document) return;
    this.#show(document);
    this.#settled = document;
    this.#sent = textOf(document);
    this.#handler.onProblem(undefined);
  }

  #read(text: string): DocumentSnapshot | undefined {
    const result = jsonCodec.decode(text);
    if (result.ok) return result.document;
    this.#handler.onProblem(result.diagnostics.map(({ message }) => message).join(' '));
    return undefined;
  }

  #show(document: DocumentSnapshot): void {
    const { session, view } = this.#editor;
    const changes = this.#hasDocument ? changesBetween(session.document, document) : undefined;
    // Changing only what differs keeps the selection, the collapsed branches and the place.
    if (changes && session.execute({ type: 'apply-changes', changes }, { origin: FROM_TEXT }).ok) {
      return;
    }
    session.load(document.toData(), { origin: FROM_TEXT });
    view.select(document.rootId);
    this.#hasDocument = true;
  }
}

function textOf(document: DocumentSnapshot): string {
  const result = jsonCodec.encode(document);
  if (!result.ok) throw new Error('The document cannot be written.');
  return result.text;
}

function emptyDocument(name: string): DocumentSnapshot {
  const opened = createSession(createDocument(name));
  if (!opened.ok) throw new Error(opened.error.message);
  return opened.session.document;
}
