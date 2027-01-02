import { randomUUID } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import {
  createRandomId,
  createSession,
  jsonCodec,
  type DocumentCommand,
  type DocumentData,
  type DocumentSession,
  type DocumentSnapshot,
  type ExecuteSuccess,
  type NodeId,
} from '../src/headless.ts';

const ENDING = '.braintornado';

/** Gives the command for a document, in which the edits before it have been carried out already. */
export type Edit = (document: DocumentSnapshot) => DocumentCommand;

export interface EditResult {
  readonly document: DocumentSnapshot;
  readonly changed: boolean;
  /** The top idea of each new branch. */
  readonly created: readonly NodeId[];
}

/** The documents in some folders. Files elsewhere and other files are out of reach. */
export class DocumentFiles {
  readonly #folders: readonly string[];

  constructor(folders: readonly string[]) {
    this.#folders = folders.map((folder) => realpathSync(folder));
  }

  read(file: string): DocumentSnapshot {
    return open(this.#find(file)).session.document;
  }

  /**
   * Carries out all edits and writes the file once, or throws an error and leaves it as it is.
   * Everything happens in one go, so that no other edit can come between reading and writing.
   */
  edit(file: string, edits: readonly Edit[]): EditResult {
    const path = this.#find(file);
    const { session, text: before } = open(path);
    const results = edits.map((edit, index) => {
      try {
        return execute(session, edit);
      } catch (error) {
        if (edits.length === 1 || !(error instanceof Error)) throw error;
        const place = `Entry ${index + 1} of ${edits.length} does not fit, so nothing was changed`;
        throw new Error(`${place}: ${error.message}`, { cause: error });
      }
    });
    const changed = results.some((result) => result.changed);
    if (changed) {
      const encoded = jsonCodec.encode(session.document);
      if (!encoded.ok) throw new Error('The document cannot be written.');
      const isWindows = before.includes('\r\n');
      replaceFile(path, isWindows ? encoded.text.replaceAll('\n', '\r\n') : encoded.text);
    }
    const created = results.flatMap((result) => result.created);
    return { document: session.document, changed, created };
  }

  #find(file: string): string {
    const found = this.#folders.map((folder) => resolve(folder, file)).find(existsSync);
    if (found === undefined) throw new Error(`There is no file ${file}.`);
    // A link must not lead out of the folders either.
    const path = realpathSync(found);
    if (!this.#folders.some((folder) => contains(folder, path))) {
      throw new Error(`${file} is outside of the folders that are open.`);
    }
    if (extname(path) !== ENDING) throw new Error(`${file} does not end in ${ENDING}.`);
    return path;
  }
}

function execute(session: DocumentSession, edit: Edit): ExecuteSuccess {
  const result = session.execute(edit(session.document));
  if (!result.ok) throw new Error(result.error.message);
  return result;
}

function contains(folder: string, path: string): boolean {
  const way = relative(folder, path);
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

function open(path: string): { readonly session: DocumentSession; readonly text: string } {
  const text = readFileSync(path, 'utf8');
  const opened = createSession(
    text.trim() === '' ? emptyDocument(basename(path, ENDING)) : decode(text),
  );
  if (!opened.ok) throw new Error(opened.error.message);
  return { session: opened.session, text };
}

/**
 * An empty file is a new document with the name of the file, as in the extension for VS Code. The
 * idea always has the same ID, because the file does not keep it until something is added.
 */
function emptyDocument(title: string): DocumentData {
  const id = 'root';
  return { documentId: createRandomId(), rootId: id, nodes: { [id]: { id, title, children: [] } } };
}

function decode(text: string): DocumentData {
  const result = jsonCodec.decode(text);
  if (result.ok) return result.document.toData();
  const reasons = result.diagnostics.map(({ message }) => message);
  throw new Error(`The file is damaged and was not changed. ${reasons.join(' ')}`);
}

/** In one step, so that nobody ever sees a half-written file, not even after a crash. */
function replaceFile(path: string, text: string): void {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, text, { mode: statSync(path).mode, flag: 'wx' });
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}
