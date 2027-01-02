import {
  McpStdioServerDefinition,
  Uri,
  workspace,
  type Event,
  type McpServerDefinitionProvider,
} from 'vscode';

/** Tells VS Code how to start the server for AI assistants. It may reach only the open folders. */
export class McpProvider implements McpServerDefinitionProvider {
  static readonly id = 'brainTornado.ideas';
  readonly onDidChangeMcpServerDefinitions: Event<void> = (listener, self, disposables) =>
    workspace.onDidChangeWorkspaceFolders(() => listener.call(self), undefined, disposables);
  readonly #program: string;
  readonly #version: string;

  constructor(extensionUri: Uri, version: string) {
    this.#program = Uri.joinPath(extensionUri, 'mcp.mjs').fsPath;
    this.#version = version;
  }

  provideMcpServerDefinitions(): McpStdioServerDefinition[] {
    const folders = (workspace.workspaceFolders ?? [])
      .filter(({ uri }) => uri.scheme === 'file')
      .map(({ uri }) => uri.fsPath);
    if (folders.length === 0) return [];
    return [
      new McpStdioServerDefinition(
        'BrainTornado',
        // VS Code itself can run programs for Node.js, so nothing has to be installed.
        process.execPath,
        [this.#program, ...folders],
        { ELECTRON_RUN_AS_NODE: '1' },
        this.#version,
      ),
    ];
  }
}
