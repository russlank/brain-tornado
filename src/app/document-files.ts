import { createDocument, type DocumentData, type DocumentSession } from '../core/index.ts';
import type { Editor } from '../editor/index.ts';
import {
  jsonCodec,
  markdownCodec,
  type Diagnostic,
  type DocumentCodec,
  type EncodeResult,
} from '../formats/index.ts';
import { chooseFile, downloadText, readText, type FileFormat } from './file-access.ts';
import type { QuestionDialog } from './question-dialog.ts';
import { createSampleDocument } from './sample-document.ts';

const JSON_FILE: FileFormat = { mimeType: 'application/json', extension: '.json' };
const MARKDOWN_FILE: FileFormat = { mimeType: 'text/markdown', extension: '.md' };
const SVG_FILE: FileFormat = { mimeType: 'image/svg+xml', extension: '.svg' };

const CODECS: ReadonlyMap<string, DocumentCodec> = new Map([
  ['json', jsonCodec],
  ['md', markdownCodec],
  ['markdown', markdownCodec],
]);
const ACCEPTED_FILES = [...CODECS.keys()].map((extension) => `.${extension}`).join(',');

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
  readonly #showMessage: (message: string) => void;
  /** Number of the last request for another document. Only that one may replace the document. */
  #lastRequest = 0;

  constructor(
    editor: Editor,
    unsavedDialog: QuestionDialog<'save' | 'discard'>,
    commitText: () => boolean,
    showMessage: (message: string) => void,
  ) {
    this.#editor = editor;
    this.#session = editor.session;
    this.#unsavedDialog = unsavedDialog;
    this.#commitText = commitText;
    this.#showMessage = showMessage;
  }

  createNew(): Promise<void> {
    return this.#replaceDocument(createEmptyDocument(), ++this.#lastRequest);
  }

  createSample(): Promise<void> {
    return this.#replaceDocument(createSampleDocument(), ++this.#lastRequest);
  }

  chooseAndOpen(): void {
    chooseFile(ACCEPTED_FILES, (file) => void this.open(file));
  }

  /** The current document stays when the file cannot be opened or a later request overtakes it. */
  async open(file: File): Promise<void> {
    const request = ++this.#lastRequest;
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
    await this.#replaceDocument(result.document.toData(), request, success);
  }

  /**
   * Returns false when no file was offered. What happens to an offered file is not known: the browser
   * does not tell whether the user has kept it.
   */
  save(): boolean {
    if (!this.#commitText()) return false;
    const pending = this.#session.prepareSave();
    if (!this.#download(jsonCodec.encode(pending.document), JSON_FILE)) return false;
    pending.confirm();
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

  async #replaceDocument(data: DocumentData, request: number, message = ''): Promise<void> {
    if (!this.#commitText()) return;
    if (this.#session.hasUnsavedChanges) {
      const answer = await this.#unsavedDialog.ask();
      if (answer === 'cancel' || request !== this.#lastRequest) return;
      if (answer === 'save' && !this.save()) return;
    }
    const result = this.#session.load(data);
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
