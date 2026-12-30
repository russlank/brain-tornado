# BrainTornado

**Think in branches.** BrainTornado is a visual brainstorming editor that runs entirely in your browser:
no account, no server, no network connection. Its editing engine is a TypeScript library that other
applications can embed.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/application-dark.png">
  <img alt="The application: a tree of ideas about a community garden, with a toolbar above and the notes of the selected idea at the right." src="docs/images/application-light.png">
</picture>

- **Fast to type.** Tab adds a child, Enter a sibling. Everything works with the keyboard.
- **Direct.** Drag a branch to move it. The preview shows exactly where it will land.
- **Safe.** Every step can be undone, files are checked before they replace your work, and unsaved work
  can be recovered after a crash.
- **Open.** Documents are readable JSON. Exchange them as Markdown, and export pictures as SVG.
- **Yours.** Nothing leaves your device.
- **Embeddable.** The editor needs no framework, and the document engine also works without a browser.

BrainTornado is a working name. There is no released version yet.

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

| Drag above an idea                                                            | Drag onto an idea                                                          | Rename in place                                                   |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![A blue bar above an idea shows the new place.](docs/images/drop-before.png) | ![A frame shows the new parent of the branch.](docs/images/drop-child.png) | ![A text field lies over the idea.](docs/images/title-editor.png) |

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

## How it works

The diagram is calculated from the document. Every input becomes a command that changes the document,
and the picture follows:

```mermaid
flowchart LR
    Input[Key, pointer, button] -->|action| Command[Command]
    Command -->|checked and applied| Document[(Document)]
    Document -->|event| Layout[Layout]
    Layout -->|only what differs| SVG[SVG]
    Document <-->|codecs| Files[JSON, Markdown]
```

That is why undo, files and changes from a host application need no drawing code of their own, and why
the engine can be tested without a browser. [How it works](docs/how-it-works.md) follows one idea all
the way from the data to the SVG element and back.

## Embed

```ts
import { createDocument, createSession, Editor } from 'brain-tornado';

const opened = createSession(createDocument('Product ideas'));
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

const editor = new Editor(document.querySelector('#diagram')!, session);

// Your code edits through the same commands as the user, who can undo them too.
session.execute({
  type: 'add-child',
  parentId: session.document.rootId,
  node: { title: 'From the host' },
});
```

[docs/embedding.md](docs/embedding.md) explains how to install the package, what the host does, and how
to use documents without a browser. [examples/embedding](examples/embedding/main.ts) is a complete page
with two editors.

## Develop

```sh
npm run check:code      # format, lint, types, unit tests and library; needs no browser
npm run test:browser    # build, then test in Chromium, Firefox and WebKit; needs Docker or local browsers
npm run check           # both; run it before you commit
```

TypeScript and Vite, with one package at run time: the Markdown parser. The
[developer guide](docs/development.md) shows where to change what, with step-by-step recipes for a new
action, command and file format.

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

| You want to                          | Read                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| use the editor                       | [Use](#use) above, then [all controls](docs/editor.md#controls)                 |
| put the editor into your application | [Embedding](docs/embedding.md), then [Visual editor](docs/editor.md)            |
| work with documents in code          | [Document engine](docs/core.md) and [File formats](docs/formats.md)             |
| understand how it works              | [How it works](docs/how-it-works.md), then [Architecture](docs/architecture.md) |
| know why it is built this way        | [Design decisions](docs/decisions.md) and [Performance](docs/performance.md)    |
| change it                            | [Developer guide](docs/development.md)                                          |

## License

[MIT](LICENSE). The application contains the Markdown parser markdown-it and the packages that it
needs. The build writes their licenses to `dist/licenses.md`. Development dependencies are listed in
`package.json`.
