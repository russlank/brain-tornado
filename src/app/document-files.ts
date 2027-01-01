import {
  createDocument,
  type DocumentData,
  type DocumentSession,
  type PendingSave,
} from '../core/index.ts';
import type { Editor } from '../editor/index.ts';
import {
  jsonCodec,
  markdownCodec,
  type Diagnostic,
  type DocumentCodec,
  type EncodeResult,
} from '../formats/index.ts';
import type { DocumentPlace } from './document-place.ts';
import { chooseFile, downloadText, fileNameOf, readText, type FileFormat } from './file-access.ts';
import {
  canLinkFiles,
  chooseFileToOpen,
  chooseFileToSave,
  LinkedFile,
  type FileType,
} from './linked-file.ts';
import type { QuestionDialog } from './question-dialog.ts';
import { createSampleDocument } from './sample-document.ts';

/** JSON inside. An ending of its own lets the device open such files with this application. */
const DOCUMENT_FILE: FileFormat = {
  mimeType: 'application/vnd.braintornado+json',
  extension: '.braintornado',
};
const MARKDOWN_FILE: FileFormat = { mimeType: 'text/markdown', extension: '.md' };
const SVG_FILE: FileFormat = { mimeType: 'image/svg+xml', extension: '.svg' };

const CODECS: ReadonlyMap<string, DocumentCodec> = new Map([
  ['braintornado', jsonCodec],
  // The ending until version 0.3.0.
  ['json', jsonCodec],
  ['md', markdownCodec],
  ['markdown', markdownCodec],
]);
const ACCEPTED_FILES = [...CODECS.keys()].map((extension) => `.${extension}`).join(',');

const SAVED_FILES: FileType = {
  description: 'BrainTornado document',
  accept: { [DOCUMENT_FILE.mimeType]: [DOCUMENT_FILE.extension] },
};
const OPENED_FILES: FileType = {
  description: 'Documents and outlines',
  accept: {
    [DOCUMENT_FILE.mimeType]: [DOCUMENT_FILE.extension],
    'application/json': ['.json'],
    'text/markdown': ['.md', '.markdown'],
  },
};

const MAX_SHOWN_PROBLEMS = 5;

/** One idea to start from. */
export function createEmptyDocument(): DocumentData {
  return createDocument('New idea');
}

/** Creating, opening, saving and exporting the document. Unsaved work is never replaced unasked. */
export class DocumentFiles {
  readonly #editor: Editor;
  readonly #session: DocumentSession;
  readonly #unsavedDialog: QuestionDialog<'save' | 'discard'>;
  /** Applies text that is being typed. Returns false when that was refused and reported. */
  readonly #commitText: () => boolean;
  /** The same for notes only, which does not interrupt the user. */
  readonly #commitNotes: () => boolean;
  readonly #showMessage: (message: string) => void;
  readonly #onSaveEnd: () => void;
  /** A new object for each document, because a save may end after another one was opened. */
  #target: { place?: DocumentPlace } = {};
  #lastSave: Promise<unknown> = Promise.resolve();
  /** Number of the last request for another document. Only that one may replace the document. */
  #lastRequest = 0;

  constructor(
    editor: Editor,
    unsavedDialog: QuestionDialog<'save' | 'discard'>,
    commitText: () => boolean,
    commitNotes: () => boolean,
    showMessage: (message: string) => void,
    /** A save has ended, well or not. That is not a change of the document, so it has no event. */
    onSaveEnd: () => void,
  ) {
    this.#editor = editor;
    this.#session = editor.session;
    this.#unsavedDialog = unsavedDialog;
    this.#commitText = commitText;
    this.#commitNotes = commitNotes;
    this.#showMessage = showMessage;
    this.#onSaveEnd = onSaveEnd;
    // The file of the previous document must never get another one, whoever loads it.
    this.#session.subscribe(({ type }) => {
      if (type === 'load') this.#target = {};
    });
  }

  /** Where saving goes, for the user. */
  get description(): string {
    return this.#target.place?.name ?? (canLinkFiles() ? 'None yet' : 'Each save is a download');
  }

  createNew(): Promise<void> {
    return this.#replaceDocument(createEmptyDocument(), ++this.#lastRequest);
  }

  createSample(): Promise<void> {
    return this.#replaceDocument(createSampleDocument(), ++this.#lastRequest);
  }

  async chooseAndOpen(): Promise<void> {
    const choice = await chooseFileToOpen(OPENED_FILES);
    if (choice === 'canceled') return;
    if (choice === 'unavailable') {
      chooseFile(ACCEPTED_FILES, (file) => void this.open(file));
      return;
    }
    await this.openHandle(choice);
  }

  /** Opens a file that the user has chosen in a dialog or on the device. */
  async openHandle(handle: FileSystemFileHandle): Promise<void> {
    // Before the file is read, because that may take longer than reading one chosen later.
    const request = ++this.#lastRequest;
    let file: File;
    try {
      file = await handle.getFile();
    } catch {
      if (request === this.#lastRequest) {
        this.#showMessage(`${handle.name} was not opened. It cannot be read.`);
      }
      return;
    }
    if (request === this.#lastRequest) await this.#open(file, request, handle);
  }

  /**
   * The current document stays when the file cannot be opened or a later request overtakes it. With a
   * handle, saving will write into the same file.
   */
  open(file: File, handle?: FileSystemFileHandle): Promise<void> {
    return this.#open(file, ++this.#lastRequest, handle);
  }

  async #open(file: File, request: number, handle?: FileSystemFileHandle): Promise<void> {
    const [, title = file.name, extension = ''] = /^(.*)\.([^.]+)$/.exec(file.name) ?? [];
    const codec = CODECS.get(extension.toLowerCase());
    if (!codec) {
      this.#showMessage(`${file.name} was not opened. Choose a file of type ${ACCEPTED_FILES}.`);
      return;
    }
    let text: string;
    try {
      text = await readText(file);
    } catch (error) {
      if (request === this.#lastRequest) {
        const reason = error instanceof Error ? error.message : String(error);
        this.#showMessage(`${file.name} was not opened. ${reason}`);
      }
      return;
    }
    if (request !== this.#lastRequest) return;

    const result = codec.decode(text, { fallbackTitle: title });
    if (!result.ok) {
      this.#showMessage(describe(`${file.name} was not opened.`, result.diagnostics));
      return;
    }
    const success = describe(`${file.name} was opened with changes.`, result.diagnostics);
    // Only the native format keeps everything, so nothing else is replaced by saving.
    const link = handle && codec === jsonCodec ? new LinkedFile(handle, text) : undefined;
    await this.#replaceDocument(result.document.toData(), request, success, link);
  }

  /**
   * Writes into the file of the document, and asks for one when there is none. Returns false when the
   * document was not saved. Browsers that cannot write files offer a download, and do not tell
   * whether the user has kept it.
   */
  save(): Promise<boolean> {
    return this.#saveAfterLast(() => this.#target.place);
  }

  /** Asks for another file, which then belongs to the document. */
  saveAs(): Promise<boolean> {
    return this.#saveAfterLast(() => undefined);
  }

  /** Whether the document has a file into which the user has saved before. */
  get canSaveUnasked(): boolean {
    return this.#target.place?.canWriteUnasked ?? false;
  }

  /** Saves in the background, only if that needs no question. A title being typed is left alone. */
  saveUnasked(): Promise<void> {
    return this.#afterLastSave(async () => {
      const target = this.#target;
      if (!target.place?.canWriteUnasked || !this.#commitNotes()) return;
      if (!this.#session.hasUnsavedChanges) return;
      const pending = this.#session.prepareSave();
      const encoded = jsonCodec.encode(pending.document);
      if (encoded.ok) await this.#write(encoded.text, target.place, target, pending);
    });
  }

  #saveAfterLast(placeOf: () => DocumentPlace | undefined): Promise<boolean> {
    const target = this.#target;
    return this.#afterLastSave(async () => {
      // While it waited, another document was opened, which nobody has asked to save.
      if (target !== this.#target) return false;
      return this.#save(placeOf());
    });
  }

  /** One at a time, so that the latest content is written last. */
  #afterLastSave<T>(action: () => Promise<T>): Promise<T> {
    const save = this.#lastSave.then(action);
    this.#lastSave = save.catch(() => undefined);
    return save;
  }

  async #save(knownPlace: DocumentPlace | undefined): Promise<boolean> {
    if (!this.#commitText()) return false;
    const target = this.#target;
    const pending = this.#session.prepareSave();
    const encoded = jsonCodec.encode(pending.document);
    let place = knownPlace;
    if (encoded.ok && !place) {
      const choice = await chooseFileToSave(
        fileNameOf(this.#title) + DOCUMENT_FILE.extension,
        SAVED_FILES,
      );
      if (choice === 'canceled') return false;
      if (choice !== 'unavailable') place = new LinkedFile(choice);
    }
    if (!encoded.ok || !place) {
      if (!this.#download(encoded, DOCUMENT_FILE)) return false;
      pending.confirm();
      this.#onSaveEnd();
      return true;
    }
    if (!(await this.#write(encoded.text, place, target, pending))) return false;
    this.#showMessage(`Saved in ${place.name}.`);
    return true;
  }

  /** Writes and makes this the place of the document. Tells the user when that fails. */
  async #write(
    text: string,
    place: DocumentPlace,
    target: { place?: DocumentPlace },
    pending: PendingSave,
  ): Promise<boolean> {
    try {
      await place.write(text);
    } catch (error) {
      // The next attempt asks for a file, so that there is always a way to save.
      if (target.place === place) delete target.place;
      const reason = error instanceof Error ? error.message : '';
      const advice = target.place ? '' : ' Save again to choose a file.';
      this.#showMessage(`${place.name} was not saved. ${reason}${advice}`);
      this.#onSaveEnd();
      return false;
    }
    target.place = place;
    pending.confirm();
    this.#onSaveEnd();
    return true;
  }

  exportMarkdown(): void {
    if (!this.#commitText()) return;
    this.#download(markdownCodec.encode(this.#session.document), MARKDOWN_FILE);
  }

  exportSvg(options: { readonly includeCollapsed: boolean }): void {
    if (!this.#commitText()) return;
    const { text, hiddenCount } = this.#editor.exportSvg(options);
    downloadText(text, this.#title, SVG_FILE);
    if (hiddenCount > 0) {
      this.#showMessage(`${hiddenCount} ideas in collapsed branches are not in the exported file.`);
    }
  }

  get #title(): string {
    const { document } = this.#session;
    return document.get(document.rootId)?.title ?? '';
  }

  #download(result: EncodeResult, format: FileFormat): boolean {
    if (result.ok) downloadText(result.text, this.#title, format);
    this.#showMessage(
      describe(
        result.ok ? 'The exported file is incomplete.' : 'Nothing was saved.',
        result.diagnostics,
      ),
    );
    return result.ok;
  }

  /** Asks what to do with unsaved work. Returns false when the current document has to stay. */
  async #canReplaceDocument(request: number): Promise<boolean> {
    if (!this.#commitText()) return false;
    while (this.#session.hasUnsavedChanges) {
      const answer = await this.#unsavedDialog.ask();
      if (answer === 'cancel' || request !== this.#lastRequest) return false;
      if (answer === 'discard') return true;
      if (!(await this.save())) return false;
      // The user may have gone on editing while the file was written. Then the question comes again.
      if (request !== this.#lastRequest || !this.#commitText()) return false;
    }
    return true;
  }

  async #replaceDocument(
    data: DocumentData,
    request: number,
    message = '',
    place?: DocumentPlace,
  ): Promise<void> {
    if (!(await this.#canReplaceDocument(request))) return;
    const result = this.#session.load(data);
    if (result.ok && place) this.#target.place = place;
    this.#showMessage(result.ok ? message : result.error.message);
    this.#editor.focus();
  }
}

/** Empty when there is nothing to tell. */
function describe(summary: string, diagnostics: readonly Diagnostic[]): string {
  if (diagnostics.length === 0) return '';
  const lines = diagnostics
    .slice(0, MAX_SHOWN_PROBLEMS)
    .map(({ message, line }) => (line === undefined ? message : `Line ${line}: ${message}`));
  const more = diagnostics.length - lines.length;
  if (more > 0) lines.push(`${more} more problems.`);
  return [summary, ...lines].join('\n');
}
