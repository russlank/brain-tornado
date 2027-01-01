import { window, type ExtensionContext } from 'vscode';
import { DiagramProvider } from './diagram-provider.ts';

/** VS Code calls this when it opens the first diagram. */
export function activate({ extensionUri, subscriptions }: ExtensionContext): void {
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
  );
}
