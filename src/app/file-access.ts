/** Far above any real document. Protects the page from freezing on a wrong choice. */
const MAX_FILE_SIZE = 50_000_000;

export interface FileFormat {
  readonly mimeType: string;
  readonly extension: string;
}

/** Offers a text as a download. The browser does not tell whether the user keeps the file. */
export function downloadText(text: string, name: string, format: FileFormat): void {
  const url = URL.createObjectURL(new Blob([text], { type: format.mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileNameOf(name) + format.extension;
  link.click();
  // Some browsers read the content only after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Lets the user choose a file. Calls back only when one was chosen, so canceling does nothing. */
export function chooseFile(accept: string, onChosen: (file: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  // Phones do not know the ending of our files and would not let the user choose them.
  if (!matchMedia('(pointer: coarse)').matches) input.accept = accept;
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) onChosen(file);
  });
  input.click();
}

/** Throws an error with a message for the user when the file cannot be read as text. */
export async function readText(file: File): Promise<string> {
  if (file.size > MAX_FILE_SIZE) throw new Error('The file is larger than 50 MB.');
  const content = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    throw new Error('The file is not UTF-8 text.');
  }
}

/** A name that is allowed in all common file systems. */
export function fileNameOf(title: string): string {
  const name = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\0-\x1f\x7f\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+/, '');
  // By characters and not by code units, so that none is cut in half.
  const short = [...name]
    .slice(0, 80)
    .join('')
    .replace(/[\s.]+$/, '');
  return short || 'Untitled';
}
