# BrainTornado

[![GitHub release](https://img.shields.io/github/v/release/russlank/brain-tornado?sort=semver&style=flat-square&logo=github&label=GitHub%20release&color=0d9488)](https://github.com/russlank/brain-tornado/releases/latest)
[![Docker Hub](https://img.shields.io/docker/v/russlank/brain-tornado?sort=semver&style=flat-square&logo=docker&logoColor=white&label=Docker%20Hub&color=0d9488)](https://hub.docker.com/r/russlank/brain-tornado/tags)
[![Docker pulls](https://img.shields.io/docker/pulls/russlank/brain-tornado?style=flat-square&logo=docker&logoColor=white&label=Pulls&color=2496ed)](https://hub.docker.com/r/russlank/brain-tornado)
[![Live demo](https://img.shields.io/badge/Live%20demo-brain.digixoil.se-1f5fd6?style=flat-square)](https://brain.digixoil.se/)
[![License: MIT](https://img.shields.io/github/license/russlank/brain-tornado?style=flat-square&color=0d9488)](LICENSE)
[![Written in TypeScript](https://img.shields.io/github/package-json/dependency-version/russlank/brain-tornado/dev/typescript?style=flat-square&logo=typescript&logoColor=white&label=TypeScript&color=3178c6)](docs/development.md)
[![Tested in Chromium, Firefox and WebKit](https://img.shields.io/badge/Tested%20in-Chromium%20%7C%20Firefox%20%7C%20WebKit-0d9488?style=flat-square)](#limitations)
[![GitHub stars](https://img.shields.io/github/stars/russlank/brain-tornado?style=flat-square&logo=github&color=0d9488)](https://github.com/russlank/brain-tornado)
[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor-%E2%9D%A4-db61a2?style=flat-square&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/russlank)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-%23FFDD00.svg?style=flat-square&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/russlank)

**Think in branches.** BrainTornado is a visual brainstorming editor that runs entirely in your browser:
no account, no server, no network connection. Its editing engine is a TypeScript library that other
applications can embed.

**[Try it now at brain.digixoil.se](https://brain.digixoil.se/).** There is nothing to install, and your ideas stay on
your device there too. Press F1 and "Open the sample" for a tree to play with.

**[Watch the five-minute video](https://youtu.be/uiT_oVP4Os4).** A broken toaster turns into the plan for a repair café,
from the first loose thought to sharing the result.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/application-dark.png">
  <img alt="The application: a tree of ideas about a community garden, with a row of icons above and a status bar below." src="docs/images/application-light.png">
</picture>

- **Fast to type.** Tab adds a child, Enter a sibling. Everything works with the keyboard, and F1 shows all
  keys.
- **Direct.** Drag a branch to move it. The preview shows exactly where it will land.
- **Connected.** Dotted lines join ideas that belong together across branches, with or without arrows and a label.
- **Easy to survey.** Write `#tags` in titles and notes, show only the ideas that match, and fold the tree level by level.
- **Safe.** Every step can be undone, files are checked before they replace your work, and unsaved work
  can be recovered after a crash.
- **At hand.** It also has a layout and gestures for phones and tablets. Install it like a program, and it starts without a
  connection.
- **Open.** Documents are readable JSON. Exchange them as Markdown, and export pictures as SVG.
- **Yours.** Nothing leaves your device.
- **Embeddable.** The editor needs no framework, and the document engine also works without a browser.

## Executive summary

**The idea.** Brainstorming starts with loose thoughts that need an order. A list hides how they relate,
and a drawing program makes you spend time on boxes and arrows. BrainTornado keeps the thoughts in a
tree: you type and move ideas, and the program does the drawing. Where ideas belong together across branches, a dotted
line joins them, and the tree stays as clear as before. Your content stays yours, in files that
you can read and on your own device.

**The product.** There are two things in one repository:

- an **application** for the browser, which is a set of static files and needs no server program
- a **library** that puts the same editor into other applications, or works with documents without
  showing anything, for example in a program on a server

**The implementation.** Everything is written in TypeScript and drawn as SVG, the picture format of the
web. There is no UI framework. The application uses one outside package, the Markdown
parser markdown-it, with the few packages that it needs. The code is divided into small parts with one task each. Tools check which part may use which, so
the document engine cannot come to depend on the browser or the user interface.

**The inside.** The document is the only source of truth, and the picture is calculated from it:

```mermaid
flowchart LR
    Input[Key, pointer, button] -->|action| Command[Command]
    Command -->|checked and applied| Document[(Document)]
    Document -->|event| Layout[Layout]
    Layout -->|only what differs| SVG[SVG]
    Document <-->|codecs| Files[JSON, Markdown]
```

1. Every key, click or drag becomes a **command**, such as "move this branch there".
2. The **engine** checks the command. It is carried out completely or not at all.
3. The engine remembers what changed. That record is all that **undo** needs, whatever the command was.
4. The **layout** calculates the place of every idea, and the **renderer** updates only the parts of the
   picture that differ.

Opening a file or a change from another application leads to the same last step, so neither needs drawing
code of its own. What changed is plain data, so it can also be repeated in another window or
[on a server](docs/server.md).
[How it works](docs/how-it-works.md) follows one idea from the data to the picture and back.

**The quality.** Automatic tests cover the engine without a browser and the editor in Chromium, Firefox and
WebKit. They run on every change that is pushed to the main branch, together with checks of the code, the
package and this documentation. The reasons for each important choice, and what it costs, are written down
in [Design decisions](docs/decisions.md).

**The state.** All of this works today; the [changelog](CHANGELOG.md) lists what each version brought. The API may
still change before version 1.0.0, and BrainTornado is a working name. It is made for one person at a time: there is no
shared editing. See [Limitations](#limitations).

## Start

**With Docker.** The image exists from version 0.2.0 on.

```sh
docker run --rm -p 127.0.0.1:8080:8080 russlank/brain-tornado    # then open http://localhost:8080
```

**From the source,** with Node.js 24, or 26 and later:

```sh
git clone https://github.com/russlank/brain-tornado.git
cd brain-tornado
npm ci         # install the locked dependencies
npm run dev    # start the development server and open the address that it prints
```

**For other people,** put the files on any web host, or use the examples for Docker Compose, Traefik and
Kubernetes. The files are `brain-tornado-app-<version>.tar.gz` in the
[releases](https://github.com/russlank/brain-tornado/releases).

[Running and deploying](docs/deployment.md) describes each way step by step, also how to build the image
yourself.

## Use

The **[user guide](docs/user-guide.md)** explains everything with pictures, starting with a first tree in a few
minutes. In short:

| To                 | Do this                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| Add ideas          | Tab adds a child and Enter a sibling; type the title and press Enter                           |
| Rename             | F2 or a double-click                                                                           |
| Move a branch      | Drag it onto, above or below another idea, or press Alt with an arrow key                      |
| Get around         | Arrow keys; drag the background to pan, Ctrl with the wheel to zoom; click on the small map    |
| Write notes        | Shift+F2, or a click on the notes mark of an idea. Point at the mark to read them              |
| Refer to an idea   | R, then click the other idea; A changes the arrows of the dotted line, F2 its label            |
| Collapse or expand | Space for one branch, Shift+Space with all its levels; E and C for one level of the whole tree |
| Undo and redo      | Ctrl+Z and Ctrl+Shift+Z                                                                        |
| Find               | Ctrl+F, then Enter or F3 for the next match, with Shift for the previous one                   |
| Tag ideas          | Write `#urgent` in a title or in notes. Click a tag below a title to see only its ideas        |
| Show only a part   | Ctrl+Shift+L, then a word, a `#tag` or `/an expression/`; Escape in the field shows all        |
| Save and open      | Ctrl+S and Ctrl+O, or drop a file into the window; Ctrl+Shift+S saves as another file          |
| Save by itself     | Alt+A, then choose how often (Chrome and Edge)                                                 |
| Change the colors  | Alt+T: as the system, light or dark                                                            |
| Reach the bars     | F6 goes from area to area, arrow keys from button to button                                    |
| Leave the diagram  | Shift+Tab, or Escape and then Tab                                                              |
| See all keys       | F1                                                                                             |

The icons offer the same actions; point at one to see its name and key.

| Drag above an idea                                                            | Drag onto an idea                                                          | Rename in place                                                   |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![A blue bar above an idea shows the new place.](docs/images/drop-before.png) | ![A frame shows the new parent of the branch.](docs/images/drop-child.png) | ![A text field lies over the idea.](docs/images/title-editor.png) |

| Read notes by pointing at the mark                                           | Find in titles, notes and labels                                        | Collapse a branch                                                     |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------- |
| ![A small window shows the notes of an idea.](docs/images/notes-preview.png) | ![The search field, and the idea that was found.](docs/images/find.png) | ![A circle tells that 6 ideas are hidden.](docs/images/collapsed.png) |

| Tags in titles and notes                                                       | Show only the ideas with a tag                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| ![Tags are colored in titles and are labels below them.](docs/images/tags.png) | ![Only the ideas tagged #food and the ones above them are left.](docs/images/filter.png) |

### Files

| Format          | Open | Save | Contains                                                             |
| --------------- | ---- | ---- | -------------------------------------------------------------------- |
| `.braintornado` | Yes  | Yes  | Everything. This is the format to work with. It is JSON inside       |
| Markdown        | Yes  | Yes  | Titles, notes, order and references. The page tells what is left out |
| SVG             | No   | Yes  | The picture, for documents and other programs                        |

Two samples to open are in [examples/documents](examples/documents).

Files with the ending `.json`, from version 0.3.0 and before, still open.

In Chrome and Edge, saving writes into the file that you have opened or chosen, and can repeat that by itself. In
other browsers it downloads a new file. No file is written before you have saved into it once. While there are unsaved changes, the
browser keeps a copy on this device and offers it after a crash or a closed page. The copy is
removed when the document is saved or given up. It is stored unencrypted, so save or discard your work
before you leave a shared computer. If you change the colors or switch off the map, the browser remembers
that too, and also how often to save.

### In VS Code

An [extension](https://marketplace.visualstudio.com/items?itemName=russlank.brain-tornado) opens `.braintornado` files as
diagrams in VS Code, beside your code and under the same version control. [BrainTornado in VS Code](docs/vscode.md) shows how to install and use it.

![A diagram in a tab of VS Code, with its toolbar and the notes.](docs/images/vscode-light.png)

### With an AI assistant

Assistants such as Copilot and Claude Code can read and edit the same files through a small MCP server on your computer.
Ask for a plan, and watch it grow in the diagram. They can also search, sort, connect and tidy up large trees. [Work with an AI assistant](docs/assistants.md) shows how.

### Install

Chrome, Edge and Safari can install the application from its page, with an icon and a window of its own. It then also
starts without a connection, and a double-click on a `.braintornado` file can open it. When there is a newer version, a
notice says so; you decide when to load it. The [user guide](docs/user-guide.md#install-it-like-a-program) shows how.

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
to use documents without a browser.

The [examples](examples/README.md) are complete programs to run and copy from: a page with two editors, and a small
[server for testing](examples/server/README.md) with a document that several windows edit. `npm run dev:server` starts it:

![Two windows with the same plan for a summer party. Ice cream was added in the left one and shows in the right one.](docs/images/server-two-windows.png)

It shows what the engine is ready for. The application itself has no server and no shared editing.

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
  on a Mac is not.
- Phones and tablets: the layout and the gestures are tested in the same browsers with simulated fingers. On real devices,
  they were tried on one Android phone, but not on an iPhone or iPad.
- Screen readers have not been tried. Automatic accessibility checks pass.
- Every idea has one parent. There can be one reference between two ideas. There are no images, and
  the application has no shared editing.
- Diagrams grow to the right only; positions are always calculated.
- Titles are plain text, and notes are shown as their source.
- Up to 1,000 visible ideas are [measured](docs/performance.md); a document can have 50,000. Hundreds of references in
  view at once are slow in WebKit, the engine of Safari.
- Only Chrome, Edge and similar browsers can save into the same file again, and so save by themselves, on HTTPS or
  localhost.
- Installing and starting without a connection need HTTPS or localhost.
- Recovery after a crash needs HTTPS or localhost, and about 5 MB of storage at most.

The limitations of the [editor](docs/editor.md#limitations) and of [Markdown](docs/formats.md#markdown)
are described there.

## Documentation

| You want to                          | Read                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| use the application                  | [User guide](docs/user-guide.md)                                                |
| run it, or install it for others     | [Running and deploying](docs/deployment.md)                                     |
| work with diagrams in VS Code        | [BrainTornado in VS Code](docs/vscode.md)                                       |
| let an AI assistant work on diagrams | [Work with an AI assistant](docs/assistants.md)                                 |
| put the editor into your application | [Embedding](docs/embedding.md), then [Visual editor](docs/editor.md)            |
| work with documents in code          | [Document engine](docs/core.md) and [File formats](docs/formats.md)             |
| keep documents on your own server    | [Documents on a server](docs/server.md)                                         |
| see it used in small programs        | [Examples](examples/README.md)                                                  |
| understand how it works              | [How it works](docs/how-it-works.md), then [Architecture](docs/architecture.md) |
| know why it is built this way        | [Design decisions](docs/decisions.md) and [Performance](docs/performance.md)    |
| change it                            | [Developer guide](docs/development.md)                                          |

## License

[MIT](LICENSE). The application contains the Markdown parser markdown-it and the packages that it
needs. The build writes their licenses to `dist/app/licenses.md`. Development dependencies are listed in
`package.json`.
