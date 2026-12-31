export interface DropListener {
  /** With a handle where the browser can write into the file. */
  onFile(file: File, handle: FileSystemFileHandle | undefined): void;
  /** Something was dropped that cannot be opened. */
  onRefused(message: string): void;
}

/** A method that TypeScript does not know, because not all browsers have it. */
interface DroppedItem extends DataTransferItem {
  getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
}

/**
 * Opens a file that is dragged from another program into the window. `hint` is shown meanwhile. The
 * browser would otherwise leave the page and show the file.
 */
export function attachFileDrop(hint: HTMLElement, listener: DropListener): void {
  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  /** A question must be answered first. */
  const isBlocked = () => document.querySelector('dialog[open]') !== null;

  addEventListener('dragover', (event) => {
    if (!event.dataTransfer || !hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = isBlocked() ? 'none' : 'copy';
    hint.hidden = isBlocked();
  });
  addEventListener('dragleave', (event) => {
    if (event.relatedTarget === null) hint.hidden = true;
  });
  addEventListener('drop', (event) => {
    if (!event.dataTransfer || !hasFiles(event)) return;
    event.preventDefault();
    hint.hidden = true;
    if (!isBlocked()) void open(event.dataTransfer, listener);
  });
}

async function open({ files, items }: DataTransfer, listener: DropListener): Promise<void> {
  const [file] = files;
  if (!file || files.length > 1) return listener.onRefused('Drop one file at a time.');
  const item: DroppedItem | undefined = [...items].find(({ kind }) => kind === 'file');
  let handle: FileSystemHandle | null | undefined;
  try {
    // Asked for at once, because the browser empties the list after the event.
    handle = await item?.getAsFileSystemHandle?.();
  } catch {
    // The file can still be read.
  }
  if (handle?.kind === 'directory') return listener.onRefused('A folder cannot be opened.');
  listener.onFile(file, handle ? (handle as FileSystemFileHandle) : undefined);
}
