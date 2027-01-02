import { lm, window, type ExtensionContext } from 'vscode';
import { DiagramProvider } from './diagram-provider.ts';
import { McpProvider } from './mcp-provider.ts';

/** VS Code calls this when it opens the first diagram, or asks for the tools for assistants. */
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
    lm.registerMcpServerDefinitionProvider(
      McpProvider.id,
      new McpProvider(extensionUri, String(extension.packageJSON.version)),
    ),
  );
}
