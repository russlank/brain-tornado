import type { Editor } from '../editor/index.ts';
import { markdownCodec } from '../formats/index.ts';
import { count } from './document-facts.ts';
import { describeProblems } from './problems.ts';

/** The content of a file, which the host saves in its own way. */
export interface ExportedFile {
  readonly text: string;
  readonly mimeType: string;
  readonly extension: '.md' | '.svg';
}

export interface ExportMenuOptions {
  /** Applies text that is being typed. Returns false when that was refused and reported. */
  readonly commitText: () => boolean;
  readonly onExport: (file: ExportedFile) => void;
  /** What the user should know about the file. Empty when there is nothing to tell. */
  readonly onMessage: (message: string) => void;
}

/** Connects the menu with the formats that other programs can read. */
export class ExportMenu {
  readonly #editor: Editor;
  readonly #options: ExportMenuOptions;

  constructor(menu: HTMLElement, editor: Editor, options: ExportMenuOptions) {
    this.#editor = editor;
    this.#options = options;
    const actions = {
      'export-markdown': () => this.#exportMarkdown(),
      'export-svg': () => this.#exportSvg(false),
      'export-svg-all': () => this.#exportSvg(true),
    };
    for (const [id, action] of Object.entries(actions)) {
      const button = menu.querySelector(`#${id}`);
      if (!button) throw new Error(`Missing element: #${id}`);
      button.addEventListener('click', () => {
        menu.hidePopover();
        if (options.commitText()) action();
      });
    }
  }

  #exportMarkdown(): void {
    const { onExport, onMessage } = this.#options;
    const result = markdownCodec.encode(this.#editor.session.document);
    if (result.ok) onExport({ text: result.text, mimeType: 'text/markdown', extension: '.md' });
    const summary = result.ok ? 'The exported file is incomplete.' : 'Nothing was saved.';
    onMessage(describeProblems(summary, result.diagnostics));
  }

  #exportSvg(includeHidden: boolean): void {
    const { onExport, onMessage } = this.#options;
    const { text, hiddenCount } = this.#editor.exportSvg({ includeHidden });
    onExport({ text, mimeType: 'image/svg+xml', extension: '.svg' });
    if (hiddenCount > 0) {
      onMessage(
        `${count(hiddenCount, 'hidden idea is', 'hidden ideas are')} not in the exported file.`,
      );
    }
  }
}
