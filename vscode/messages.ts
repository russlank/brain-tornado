/** From the diagram to VS Code. */
export type ToHost =
  /** The diagram can receive the text now. */
  | { readonly type: 'ready' }
  /** The user has changed the document; this is its whole text. */
  | { readonly type: 'edit'; readonly text: string }
  | { readonly type: 'save' }
  /** Something was refused. */
  | { readonly type: 'warn'; readonly message: string }
  | { readonly type: 'open-as-text' }
  /** VS Code asks the user where to save this. */
  | { readonly type: 'export'; readonly text: string; readonly extension: '.md' | '.svg' }
  | { readonly type: 'show-map'; readonly isShown: boolean };

/** From VS Code to the diagram. */
export type ToWebview =
  /** The text that counts now, unless the diagram itself has sent it. */
  | {
      readonly type: 'text';
      readonly text: string;
      /** Title for the document when the file is still empty. */
      readonly name: string;
    }
  /** The setting for the map in the corner, which is the same for all diagrams. */
  | { readonly type: 'map'; readonly isShown: boolean };
