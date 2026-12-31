/** The part of the File System Access API that TypeScript does not know, because not all browsers have it. */
interface FilePickers {
  showSaveFilePicker?(options: {
    readonly suggestedName: string;
    readonly types: readonly FileType[];
  }): Promise<FileSystemFileHandle>;
  showOpenFilePicker?(options: {
    readonly types: readonly FileType[];
  }): Promise<FileSystemFileHandle[]>;
}

export interface FileType {
  readonly description: string;
  /** File endings, by media type. */
  readonly accept: Readonly<Record<string, readonly string[]>>;
}

/** `unavailable` when this browser, or a page around this one, does not allow it. */
export type Choice = FileSystemFileHandle | 'canceled' | 'unavailable';

const pickers = window as FilePickers;

export function canLinkFiles(): boolean {
  return pickers.showSaveFilePicker !== undefined;
}

/** Asks for a new file, or for one to replace. */
export function chooseFileToSave(suggestedName: string, type: FileType): Promise<Choice> {
  return outcomeOf(pickers.showSaveFilePicker?.({ suggestedName, types: [type] }));
}

export function chooseFileToOpen(type: FileType): Promise<Choice> {
  return outcomeOf(pickers.showOpenFilePicker?.({ types: [type] }).then(([file]) => file));
}

async function outcomeOf(choice: Promise<FileSystemFileHandle | undefined> | undefined) {
  try {
    return (await choice) ?? 'unavailable';
  } catch (error) {
    return nameOf(error) === 'AbortError' ? 'canceled' : 'unavailable';
  }
}

/** A file on the device that belongs to the open document, so that saving can write into it. */
export class LinkedFile {
  readonly #handle: FileSystemFileHandle;
  /** What the file should contain; undefined when its content does not matter. */
  #text: string | undefined;
  #hasWritten = false;

  constructor(handle: FileSystemFileHandle, text?: string) {
    this.#handle = handle;
    this.#text = text;
  }

  get name(): string {
    return this.#handle.name;
  }

  /** Whether writing was allowed before. Otherwise the browser may ask for permission. */
  get hasWritten(): boolean {
    return this.#hasWritten;
  }

  /**
   * Replaces the content completely or not at all. Throws an error with a message for the user, also
   * when the content is not what was last read or written here: it may be newer work.
   */
  async write(text: string): Promise<void> {
    try {
      await this.#expectUnchanged();
      // The browser may ask for permission here. It replaces the file only when `close` succeeds.
      const writable = await this.#handle.createWritable();
      try {
        await writable.write(text);
        await writable.close();
      } catch (error) {
        await writable.abort().catch(() => undefined);
        throw error;
      }
    } catch (error) {
      throw new Error(describe(error), { cause: error });
    }
    this.#text = text;
    this.#hasWritten = true;
  }

  async #expectUnchanged(): Promise<void> {
    if (this.#text === undefined) return;
    const file = await this.#handle.getFile();
    if ((await file.text()) !== this.#text) throw new Error('Another program has changed it.');
  }
}

const REASONS: ReadonlyMap<string, string> = new Map([
  ['NotAllowedError', 'The browser has no permission to change it.'],
  ['NoModificationAllowedError', 'Another program is using it.'],
  ['NotFoundError', 'It is no longer there.'],
  ['QuotaExceededError', 'There is not enough space.'],
]);

function describe(error: unknown): string {
  return (
    REASONS.get(nameOf(error)) ??
    (error instanceof Error ? error.message : 'The reason is unknown.')
  );
}

function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : '';
}
