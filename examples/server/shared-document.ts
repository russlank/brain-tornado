import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  createDocument,
  createSession,
  type DocumentData,
  type DocumentSession,
} from '../../src/headless.ts';

/** What the file of a document contains, and what a client gets when it connects. */
export interface StoredDocument {
  readonly revision: number;
  readonly document: DocumentData;
}

/** The session that counts, and its file. There must be only one of these for each document. */
export class SharedDocument {
  readonly session: DocumentSession;
  readonly #file: string;
  #savedRevision: number;
  #lastSave: Promise<void> = Promise.resolve();

  /** Reads the file, or begins a document when there is none. A damaged file is an error. */
  static async open(file: string, title: string): Promise<SharedDocument> {
    const { revision, document } = (await readStored(file)) ?? {
      revision: 0,
      document: createDocument(title),
    };
    const opened = createSession(document, { revision });
    if (!opened.ok) throw new Error(`${file}: ${opened.error.message}`);
    return new SharedDocument(opened.session, file);
  }

  private constructor(session: DocumentSession, file: string) {
    this.session = session;
    this.#file = file;
    this.#savedRevision = session.revision;
  }

  get content(): StoredDocument {
    return { revision: this.session.revision, document: this.session.document.toData() };
  }

  /** Ends when everything that the session has now is in the file. */
  save(): Promise<void> {
    // One after the other, so that an older content never replaces a newer one.
    const save = this.#lastSave.then(() => this.#write());
    this.#lastSave = save.catch(() => undefined);
    return save;
  }

  async #write(): Promise<void> {
    const { content } = this;
    if (content.revision === this.#savedRevision) return;
    await mkdir(dirname(this.#file), { recursive: true });
    // Renaming replaces the file completely or not at all.
    await writeFile(`${this.#file}.new`, JSON.stringify(content, null, 2));
    await rename(`${this.#file}.new`, this.#file);
    this.#savedRevision = content.revision;
  }
}

async function readStored(file: string): Promise<StoredDocument | undefined> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as StoredDocument;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}
