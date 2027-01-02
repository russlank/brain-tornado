import { Uri, window, workspace } from 'vscode';

const TYPES = { '.md': 'Markdown', '.svg': 'SVG' };

/** Asks where to save, and suggests the name of the diagram beside it. */
export async function exportFile(
  diagram: Uri,
  { text, extension }: { readonly text: string; readonly extension: keyof typeof TYPES },
): Promise<void> {
  const path = diagram.path.replace(/\.braintornado$/, '') + extension;
  const uri = await window.showSaveDialog({
    title: `Export as ${TYPES[extension]}`,
    saveLabel: 'Export',
    filters: { [TYPES[extension]]: [extension.slice(1)] },
    defaultUri: diagram.with({ path }),
  });
  if (!uri) return;
  const content = await workspace.encode(text, { encoding: 'utf8' });
  await workspace.fs.writeFile(uri, content);
}
