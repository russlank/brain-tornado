import {
  commands,
  Uri,
  window,
  workspace,
  type CustomTextEditorProvider,
  type TextDocument,
  type Webview,
  type WebviewPanel,
} from 'vscode';
import type { ToHost, ToWebview } from '../messages.ts';
import page from '../webview/index.html?raw';
import { DocumentText } from './document-text.ts';

/**
 * Shows the text of a file as a diagram. VS Code owns that text and with it saving, undo, recovery
 * and changes from outside. This class only carries the text between VS Code and the diagram.
 */
export class DiagramProvider implements CustomTextEditorProvider {
  static readonly viewType = 'brainTornado.diagram';
  readonly #extensionUri: Uri;

  constructor(extensionUri: Uri) {
    this.#extensionUri = extensionUri;
  }

  resolveCustomTextEditor(document: TextDocument, { webview, onDidDispose }: WebviewPanel): void {
    const text = new DocumentText(document);
    const show = () => {
      const message: ToWebview = { type: 'text', text: text.show(), name: nameOf(document.uri) };
      void webview.postMessage(message);
    };
    const receive = async (message: ToHost) => {
      switch (message.type) {
        case 'ready':
          return show();
        case 'edit':
          // Refused for example in a read-only file. The diagram then goes back to what counts.
          if (!(await text.replace(message.text))) show();
          return;
        case 'save':
          await document.save();
          return;
        case 'warn':
          void window.showWarningMessage(message.message);
          return;
        case 'open-as-text':
          await commands.executeCommand('vscode.openWith', document.uri, 'default');
      }
    };
    // One after the other, so that saving never comes before the edit that it is for.
    let last = Promise.resolve();
    const subscriptions = [
      webview.onDidReceiveMessage((message: ToHost) => {
        last = last.then(() => receive(message)).catch(reportError);
      }),
      workspace.onDidChangeTextDocument((event) => {
        if (event.document === document && !text.isShown) show();
      }),
    ];
    onDidDispose(() => {
      for (const subscription of subscriptions) subscription.dispose();
    });
    const files = Uri.joinPath(this.#extensionUri, 'webview');
    webview.options = { enableScripts: true, localResourceRoots: [files] };
    webview.html = pageFor(webview, files);
  }
}

/** The page may load only the files of the extension. Styles in the page are needed by the diagram. */
function pageFor(webview: Webview, files: Uri): string {
  const source = webview.cspSource;
  const policy = `default-src 'none'; script-src ${source}; style-src ${source} 'unsafe-inline'`;
  return page
    .replace('%POLICY%', policy)
    .replaceAll('%FILES%', webview.asWebviewUri(files).toString());
}

function nameOf(uri: Uri): string {
  const file = uri.path.split('/').at(-1) ?? '';
  return file.replace(/\.braintornado$/, '');
}

function reportError(error: unknown): void {
  void window.showErrorMessage(error instanceof Error ? error.message : String(error));
}
