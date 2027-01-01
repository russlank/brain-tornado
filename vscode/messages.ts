/** From the diagram to VS Code. */
export type ToHost =
  /** The diagram can receive the text now. */
  | { readonly type: 'ready' }
  /** The user has changed the document; this is its whole text. */
  | { readonly type: 'edit'; readonly text: string }
  | { readonly type: 'save' }
  /** Something was refused. */
  | { readonly type: 'warn'; readonly message: string }
  | { readonly type: 'open-as-text' };

/** From VS Code to the diagram: the text that counts now, unless the diagram itself has sent it. */
export interface ToWebview {
  readonly type: 'text';
  readonly text: string;
  /** Title for the document when the file is still empty. */
  readonly name: string;
}
