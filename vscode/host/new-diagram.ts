import { commands, Uri, window, workspace, WorkspaceEdit } from 'vscode';
import { DiagramProvider } from './diagram-provider.ts';

const ENDING = '.braintornado';

/** Asks for a name and a place first, because the first idea gets the name of the file. */
export async function createDiagram(): Promise<void> {
  const folder = workspace.workspaceFolders?.[0]?.uri;
  const chosen = await window.showSaveDialog({
    title: 'New BrainTornado Diagram',
    saveLabel: 'Create',
    filters: { BrainTornado: [ENDING.slice(1)] },
    ...(folder && { defaultUri: Uri.joinPath(folder, `diagram${ENDING}`) }),
  });
  if (!chosen) return;
  const uri = chosen.path.endsWith(ENDING)
    ? chosen
    : chosen.with({ path: `${chosen.path}${ENDING}` });
  const edit = new WorkspaceEdit();
  // A file that is there already is opened and keeps its content.
  edit.createFile(uri, { ignoreIfExists: true });
  if (!(await workspace.applyEdit(edit))) throw new Error(`${uri.fsPath} cannot be created.`);
  await commands.executeCommand('vscode.openWith', uri, DiagramProvider.viewType);
}
