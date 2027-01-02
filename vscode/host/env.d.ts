/** The only thing that the extension needs from Node.js, in which VS Code runs it. */
declare const process: { readonly execPath: string };

declare module '*.html?raw' {
  const content: string;
  export default content;
}
