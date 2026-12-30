# BrainTornado

A local-first visual brainstorming editor. Ideas form an ordered tree that is edited directly on an
interactive SVG diagram, saved as JSON, and converted to and from Markdown. The editing engine is
framework-independent TypeScript, so that other applications can embed it.

It runs entirely in the browser, without an account, a server or a network connection. BrainTornado is
a working name.

## Start

Node.js 24, or 26 and later, is required.

```sh
npm ci         # install the locked dependencies
npm run dev    # start the development server and open the address that it prints
```

To deliver the application, run `npm run build` and copy `dist/` to any static web host. It works from
any path. `npm run preview` serves the result locally.

## Use

| To                 | Do this                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| Add ideas          | Tab adds a child and Enter a sibling; type the title and press Enter       |
| Rename             | F2 or a double-click                                                       |
| Move a branch      | Drag it onto, above or below another idea, or press Alt+Up and Alt+Down    |
| Get around         | Arrow keys; drag the background to pan, Ctrl with the wheel to zoom        |
| Collapse or expand | Space, or a click on the circle beside an idea                             |
| Undo and redo      | Ctrl+Z and Ctrl+Shift+Z                                                    |
| Find               | Ctrl+F, then Enter for the next match and Shift+Enter for the previous one |
| Save and open      | Ctrl+S and Ctrl+O                                                          |
| Leave the diagram  | Shift+Tab, or Escape and then Tab                                          |

The toolbar offers the same actions. All controls are listed in [docs/editor.md](docs/editor.md#controls).

### Files

| Format   | Open | Save | Contains                                                            |
| -------- | ---- | ---- | ------------------------------------------------------------------- |
| JSON     | Yes  | Yes  | Everything. This is the format to work with                         |
| Markdown | Yes  | Yes  | Titles, notes, hierarchy and order. The page tells what is left out |
| SVG      | No   | Yes  | The picture, for documents and other programs                       |

Two samples to open are in [examples/documents](examples/documents).

Saving downloads a file; nothing is saved without being asked. While there are unsaved changes, the
browser keeps a copy on this device and offers it after a crash or a closed page. The copy is
removed when the document is saved or given up. It is stored unencrypted, so save or discard your work
before you leave a shared computer.

## Embed

```ts
import { createDocument, createSession, Editor } from 'brain-tornado';

const opened = createSession(createDocument('Product ideas'));
if (!opened.ok) throw new Error(opened.error.message);
const editor = new Editor(document.querySelector('#diagram')!, opened.session);
```

[docs/embedding.md](docs/embedding.md) explains how to install the package, what the host does, and how
to use documents without a browser. [examples/embedding](examples/embedding/main.ts) is a complete page
with two editors.

## Develop

| Command                 | Purpose                                                       |
| ----------------------- | ------------------------------------------------------------- |
| `npm run check`         | Run every check below, also the ones in the browser           |
| `npm run check:code`    | Format, lint, types, unit tests and library; needs no browser |
| `npm test`              | Tests that need no browser                                    |
| `npm run test:library`  | Pack the library and use it in a separate project             |
| `npm run test:browser`  | Build, then test in Chromium, Firefox and WebKit              |
| `npm run build`         | Build the application into `dist/`                            |
| `npm run build:library` | Build the package for other applications into `dist-library/` |
| `npm run measure`       | Measure the performance of the editor                         |

Browser tests need Docker or local browsers; see [docs/development.md](docs/development.md).

## Limitations

- Browsers: the current desktop versions of Chromium, Firefox and WebKit are tested, on Linux. Safari
  on a Mac, phones, tablets and touch screens are not.
- Screen readers have not been tried. Automatic accessibility checks pass.
- Every idea has one parent. There are no links between branches, images or shared editing.
- Diagrams grow to the right only; positions are always calculated.
- Titles are plain text, and notes are shown as their source.
- Up to 1,000 visible ideas are [measured](docs/performance.md); a document can have 50,000.
- Recovery after a crash needs HTTPS or localhost, and about 5 MB of storage at most.

The limitations of the [editor](docs/editor.md#limitations) and of [Markdown](docs/formats.md#markdown)
are described there.

## Documentation

- [Architecture](docs/architecture.md): responsibilities, dependency rules and design decisions
- [Embedding](docs/embedding.md): using the package in other applications
- [Document engine](docs/core.md): commands, undo, events and limits
- [Visual editor](docs/editor.md): API, controls, SVG export and behavior
- [File formats](docs/formats.md): JSON structure, Markdown rules and warnings
- [Performance](docs/performance.md): measurements
- [Development](docs/development.md): repository layout, tests and conventions

## License

[MIT](LICENSE). The application contains the Markdown parser markdown-it and the packages that it
needs. The build writes their licenses to `dist/licenses.md`. Development dependencies are listed in
`package.json`.
