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
} from '../src/headless.ts';

const ENDING = '.braintornado';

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
   * Carries out a command and writes the file, or throws an error and leaves it as it is. Everything
   * happens in one go, so that no other edit can come between reading and writing.
   */
  edit(
    file: string,
    commandFor: (document: DocumentSnapshot) => DocumentCommand,
  ): ExecuteSuccess & { readonly document: DocumentSnapshot } {
    const path = this.#find(file);
    const { session, text: before } = open(path);
    const result = session.execute(commandFor(session.document));
    if (!result.ok) throw new Error(result.error.message);
    if (result.changed) {
      const encoded = jsonCodec.encode(session.document);
      if (!encoded.ok) throw new Error('The document cannot be written.');
      const isWindows = before.includes('\r\n');
      replaceFile(path, isWindows ? encoded.text.replaceAll('\n', '\r\n') : encoded.text);
    }
    return { ...result, document: session.document };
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
