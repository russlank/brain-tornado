import { commands, lm, window, type ExtensionContext } from 'vscode';
import { DiagramProvider } from './diagram-provider.ts';
import { McpProvider } from './mcp-provider.ts';
import { createDiagram } from './new-diagram.ts';

/** VS Code calls this when something of the extension is needed for the first time. */
export function activate({ extension, extensionUri, subscriptions }: ExtensionContext): void {
  subscriptions.push(
    window.registerCustomEditorProvider(
      DiagramProvider.viewType,
      new DiagramProvider(extensionUri),
      {
        // A diagram in a hidden tab keeps its selection, its place and text that is being typed.
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: true,
      },
    ),
    commands.registerCommand('brainTornado.newDiagram', createDiagram),
    lm.registerMcpServerDefinitionProvider(
      McpProvider.id,
      new McpProvider(extensionUri, String(extension.packageJSON.version)),
    ),
  );
}
