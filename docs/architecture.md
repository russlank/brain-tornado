# Architecture

This page describes the parts of BrainTornado, how they work together and which rules keep them apart.
Read [How it works](how-it-works.md) first if you want to see the parts in action.
[Design decisions](decisions.md) has the reasons and alternatives.

- [The parts](#the-parts)
- [Principles, and the code behind them](#principles-and-the-code-behind-them)
- [Objects at run time](#objects-at-run-time)
- [Who owns which state](#who-owns-which-state)
- [Inside the core](#inside-the-core)
- [Inside the view state](#inside-the-view-state)
- [Inside the renderer](#inside-the-renderer)
- [Inside the editor](#inside-the-editor)
- [Inside the application](#inside-the-application)
- [Inside the extension for VS Code](#inside-the-extension-for-vs-code)
- [Inside the MCP server](#inside-the-mcp-server)
- [Errors and untrusted input](#errors-and-untrusted-input)
- [How the rules are enforced](#how-the-rules-are-enforced)

## The parts

```mermaid
flowchart TD
    Host["Application, or another host"]
    subgraph Browser["Needs a browser"]
        Editor[Editor]
        Interaction[Interaction]
        Renderer[SVG renderer]
    end
    subgraph Headless["Works without a browser"]
        View[View state]
        Layout[Layout]
        Formats[Formats]
        Core[Core]
    end
    Host --> Editor
    Host --> Formats
    Host --> Core
    Editor --> Interaction
    Editor --> Renderer
    Editor --> Layout
    Editor --> View
    Renderer --> Layout
    Renderer --> View
    Interaction --> Core
    View --> Core
    Layout --> Core
    Formats --> Core
```

An arrow means "imports". All of them point towards the core, and the core imports nothing. Left out of
the picture: the editor and the renderer also use the core directly, and all parts except the formats,
the core and the application use `src/geometry`.

| Part         | Folder              | Responsibility                                                   | Must not know                |
| ------------ | ------------------- | ---------------------------------------------------------------- | ---------------------------- |
| Core         | `src/core/`         | Documents, commands, undo, change events                         | Browser, pictures, files     |
| Geometry     | `src/geometry/`     | Points, sizes, rectangles                                        | Everything else              |
| Layout       | `src/layout/`       | Positions, line breaks, drop places                              | SVG, fonts, selection        |
| View state   | `src/view/`         | Selection, collapsed branches, filter, camera, arrow key targets | SVG, input                   |
| Formats      | `src/formats/`      | JSON and Markdown to and from documents                          | Sessions, dialogs            |
| SVG renderer | `src/renderer-svg/` | Measures and draws; tells what is under the pointer              | Commands, keys               |
| Interaction  | `src/interaction/`  | Recognizes gestures and keys                                     | What they mean               |
| Editor       | `src/editor/`       | Connects the parts; actions; API for hosts                       | Files, page around it        |
| Shared UI    | `src/ui/`           | Buttons, search, help, notes and colors for hosts                | Files, page around it        |
| Application  | `src/app/`          | Files, recovery, updates, layout for phones                      | Everything inside the editor |
| Extension    | `vscode/`           | The editor in a tab of VS Code                                   | Everything inside the editor |
| MCP server   | `mcp/`              | Tools for AI assistants                                          | The editor, VS Code          |

The last column is the useful one when you wonder where new code belongs.

**Two entrances.** The application in this repository imports the parts that it needs. Other programs import one of two
files that list what is public:

| Entrance          | In the package           | Contains                                    |
| ----------------- | ------------------------ | ------------------------------------------- |
| `src/headless.ts` | `brain-tornado/headless` | Core and formats. Works without a browser   |
| `src/index.ts`    | `brain-tornado`          | The same, and the editor with what it needs |

The [examples](../examples/README.md) use nothing else.

## Principles, and the code behind them

### One document, everything else is derived

The picture, its geometry and all files are calculated from the document. There is no second copy
of the content that could become outdated. The renderer gets the following from outside. It can read, but
it has no way to change anything:

<!-- source: src/renderer-svg/diagram-source.ts -->

```ts
export interface DiagramSource {
  readonly document: DocumentSnapshot;
  isCollapsed(id: NodeId): boolean;
  visibleChildrenOf(id: NodeId): readonly NodeId[];
  /** Whether the node is shown only because of others, and therefore paler. */
  isOnTheWay(id: NodeId): boolean;
}
```

### One way to change data

Every change is a command. `runCommand` takes a document and returns another one; it never modifies the
one it got. The work is done on a _draft_, a scratch copy of what changes. If the command turns out to be
impossible, the draft is thrown away, so there are no half-finished edits:

<!-- source: src/core/commands/run-command.ts -->

```ts
export function runCommand(
  document: DocumentSnapshot,
  command: DocumentCommand,
  context: CommandContext,
): CommandSuccess | Failure {
  try {
    // `?.` because a command from outside the type system may be null.
    return command?.type === 'apply-changes'
      ? { ok: true, ...receiveChanges(document, command.changes, context.limits) }
      : { ok: true, ...edit(document, command, context) };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.reason };
    throw error;
  }
}
```

### Each module has one reason to change

Files are small and named after their job. Dragging a branch is a good example. It could be one big
function, but it is five pieces, and each can change without the others:

| Question                           | Answered by                        | Tested            |
| ---------------------------------- | ---------------------------------- | ----------------- |
| Is this a drag, a click, a cancel? | `src/interaction/branch-drag.ts`   | In browsers       |
| The same question for fingers      | `src/interaction/touch-input.ts`   | In browsers       |
| Which place is at this point?      | `src/layout/drop-place.ts`         | Without a browser |
| What would the drop do?            | `src/editor/branch-move.ts`        | In browsers       |
| How does the preview look?         | `src/renderer-svg/drop-preview.ts` | In browsers       |

### Extend by adding

Adding something new should not mean editing many old places. Commands, for example, are entries in a
table. The type of that table demands an entry for each kind of command, so the compiler tells you when
one is missing:

<!-- source: src/core/commands/handlers.ts -->

```ts
type Handlers = {
  readonly [T in SingleCommand['type']]: Handler<Extract<SingleCommand, { type: T }>>;
};
```

Undo, events and drawing need no change for a new command, because they work with changed nodes. Actions,
keys and file formats are tables in the same way. The [developer guide](development.md#recipes) has a
recipe for each.

### Ask only for what is needed

The less a piece of code asks for, the more places can use it, and the easier it is to test. The view
state needs only two things from a session, the document and its events, and says exactly that:

<!-- source: src/view/view-state.ts -->

```ts
constructor(session: Pick<DocumentSession, 'document' | 'subscribe'>) {
  this.#document = session.document;
  this.#selected = Object.freeze([this.#document.rootId]);
  this.#unsubscribe = session.subscribe((event) => this.#follow(event));
}
```

The layout asks for a root and two functions instead of a document. Therefore the same layout serves the screen,
the export with all branches expanded, and tests with invented sizes:

<!-- source: src/layout/tree-layout.ts -->

```ts
export interface LayoutSource {
  readonly rootId: NodeId;
  childrenOf(id: NodeId): readonly NodeId[];
  sizeOf(id: NodeId): Size;
}
```

### Pass in what can differ

Some things are different in the browser, in Node.js and in tests. Such things are passed in from outside.
Line breaking gets a function that measures
text: a canvas in the browser, and in a test a function that counts letters. A session can be given an
ID generator in the same way, so tests have predictable IDs.

<!-- source: src/renderer-svg/text-sizer.ts -->

```ts
export function createCanvasMeasure(fontFamily: string, fontSize: number): MeasureWidth {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('This browser cannot measure text.');
  // The same setting as in the style of the diagram.
  context.textRendering = 'geometricPrecision';
  context.font = `${fontSize}px ${fontFamily}`;
  return (text) => context.measureText(text).width;
}
```

Dragging works the same way. The code that recognizes the gesture calls the four functions below. It does
not know what they do; in the editor, `BranchMove` moves branches with them:

<!-- source: src/interaction/branch-drag.ts -->

```ts
export interface DragHandler {
  start(nodeId: NodeId): void;
  /** The pointer is at this point, in CSS pixels within the element. */
  move(point: Point): void;
  drop(): void;
  cancel(): void;
}
```

### Interchangeable implementations

Things of the same kind have the same interface, so one can take the place of another. The application
chooses a codec by the file name, and from then on treats all formats the same:

<!-- source: src/formats/codec.ts -->

```ts
export interface DocumentCodec {
  /** Reads untrusted text. The resulting document is valid and within the default limits. */
  decode(source: string, options?: DecodeOptions): DecodeResult;
  encode(document: DocumentSnapshot): EncodeResult;
}
```

The export uses this too. To export what is on the screen, it passes the view. To export everything, it
passes a small object that says "nothing is hidden":

<!-- source: src/editor/editor.ts -->

```ts
exportSvg({ includeHidden = false } = {}): SvgExport {
  const { document } = this.session;
  const everything: DiagramSource = {
    document,
    isCollapsed: () => false,
    visibleChildrenOf: (id) => document.get(id)?.children ?? [],
    isOnTheWay: () => false,
  };
  return exportSvg(includeHidden ? everything : this.view, this.#diagram.fontFamily);
}
```

## Objects at run time

One page can have several sessions, and one session several editors:

```mermaid
flowchart TD
    subgraph Session["DocumentSession: the open document"]
        Snapshot["DocumentSnapshot<br/>immutable, replaced by each edit"]
        History["History<br/>undo and redo"]
        Publisher["Publisher<br/>event delivery"]
    end
    subgraph E1["Editor 1"]
        V1[ViewState]
        D1[SvgDiagram]
        T1[TextEditor]
        A1[Actions and keys]
        F1[FrameScheduler]
    end
    subgraph E2["Editor 2"]
        V2["ViewState, SvgDiagram, ..."]
    end
    E1 -->|execute, undo, redo| Session
    E2 -->|execute, undo, redo| Session
    Session -->|events| E1
    Session -->|events| E2
```

The session does not know its editors; they subscribe. `editor.dispose()` ends the subscriptions and
removes every listener, and the session lives on. All listeners that the editor adds are
connected to one `AbortSignal`. One call removes them all, so none is forgotten.

**Sessions in several places.** Sessions do not know each other either. To keep two of them equal, for example in a page and
on a server, something between them listens to one and runs `apply-changes` in the other. In the
[server example](../examples/server/README.md#how-it-works) this is the class `Connection`. Neither the session nor the
editor has any code for it. [Documents on a server](server.md) describes the rules.

## Who owns which state

| State            | Examples                                      | Owner                      | In files | Undo                |
| ---------------- | --------------------------------------------- | -------------------------- | -------- | ------------------- |
| Document         | Ideas, notes, hierarchy, order                | `DocumentSession`          | Yes      | Yes                 |
| View             | Selection, collapsed branches, filter, camera | `ViewState`                | No       | No                  |
| Unfinished input | A title being typed, a drag                   | `TextEditor`, `BranchMove` | No       | Becomes one command |
| Derived          | Sizes, positions, SVG elements                | `SvgDiagram`               | No       | Calculated again    |

The rule for new state: if two users who open the same file should both see it, it belongs in the
document. Otherwise it belongs in the view.

## Inside the core

The core has three layers, and each may import only from those below it:

```mermaid
flowchart TD
    subgraph S["session/ : the document over time"]
        DS[DocumentSession] --> H[History]
        DS --> P[Publisher]
    end
    subgraph C["commands/ : one edit"]
        RC[run-command] --> HA[handlers] --> CH[checks]
        HA --> DR[Draft]
        RC --> RE[received-changes]
    end
    subgraph M["model/ : the document and its rules"]
        SN[DocumentSnapshot]
        TR["tree: the rules of a tree"]
        RD["read: check untrusted data"]
    end
    S --> C --> M
```

An edit runs through them like this:

```mermaid
sequenceDiagram
    participant Caller
    participant Session
    participant Commands as runCommand
    participant Draft
    participant History
    participant Listeners

    Caller->>Session: execute(command)
    Session->>Commands: document, command
    Commands->>Draft: stage the edit
    alt a check fails
        Commands-->>Session: error
        Session-->>Caller: ok: false, and nothing has changed
    else all checks pass
        Draft-->>Commands: changed nodes
        Commands->>Commands: apply them, check the whole tree
        Commands-->>Session: new document and changes
        Session->>History: add the changes
        Session->>Session: replace the document, count the revision
        Session->>Listeners: one event
        Session-->>Caller: ok: true
    end
```

Checking the whole tree after each edit is a safety net: if a handler has a bug, the edit fails with an
exception instead of damaging the document. [Document engine](core.md) describes the core for its users.

## Inside the view state

`ViewState` answers one question for everybody: `visibleChildrenOf(id)`. The layout, the arrow keys, the map and the export ask it, and
none of them knows whether an idea is missing because of a collapsed branch or a filter.

| File            | Job                                                                         |
| --------------- | --------------------------------------------------------------------------- |
| `view-state.ts` | Selection, collapsed branches and camera, and events when they change       |
| `filtered.ts`   | What a filter leaves of a document: the matches, and the ideas above them   |
| `levels.ts`     | Which branches to collapse to see one level more or less, or a whole branch |
| `navigation.ts` | Where an arrow key leads                                                    |
| `camera.ts`     | Calculations for panning, zooming and fitting                               |

The last three only calculate, so they are tested with a few lines.

## Inside the renderer

`SvgDiagram` owns the elements. The rest is split so that the screen and the exported file share
everything that must look the same:

```mermaid
flowchart LR
    Scene["scene.ts, visible-references.ts<br/>layout, lines, colors by branch"] --> Live["svg-diagram.ts<br/>node-element.ts<br/>reference-element.ts<br/>on the screen"]
    Scene --> Export["export-svg.ts<br/>as a file"]
    Sizer["sizers.ts, text-sizer.ts, card.ts<br/>line breaks, box sizes, places of tags"] --> Scene
    Style["style.ts, paths.ts<br/>colors, sizes, shapes of lines"] --> Live
    Style --> Export
    Scene --> Map["overview-map.ts<br/>small map"]
    Drop["drop-preview.ts"] --> Live
```

The SVG has a fixed structure. Later groups are drawn on top of earlier ones. The ideas are in
reading order, because screen readers follow that order:

```text
svg.bt-diagram            role="tree", the only element that takes the focus
├── style                 all styles, with light and dark colors
└── g.bt-viewport         the camera, as one transform
    ├── g.bt-edges        path[data-edge-to], one for each idea except the root
    ├── g.bt-references   g[data-reference], one for each dotted line
    ├── g.bt-nodes        g[data-node-id], one for each visible idea
    └── g.bt-drop         preview of a drag, otherwise empty
```

## Inside the editor

`Editor` connects the parts and schedules drawing. What the user can do is spread over small files:

| File                              | Job                                                              |
| --------------------------------- | ---------------------------------------------------------------- |
| `actions.ts`                      | A table of named actions: label, whether available, effect       |
| `reference-actions.ts`            | The part of this table for references                            |
| `default-keys.ts`                 | Which key starts which action                                    |
| `text-editor.ts`, `text-edits.ts` | The text field, and what its text does to the document           |
| `branch-move.ts`                  | Turns a drag with mouse or finger into a preview and one command |
| `new-reference.ts`                | Chooses the other idea of a new reference                        |
| `clipboard.ts`                    | Copy, cut and paste                                              |
| `notes-preview.ts`                | Shows notes while the pointer rests on their mark                |
| `frame-scheduler.ts`              | Combines all requests before the next frame into one             |

Keys, toolbar buttons and hosts all go through `editor.run(name)`, so they cannot behave differently:

```mermaid
flowchart LR
    Key[Key] --> Run["editor.run(name)"]
    Button[Toolbar button] --> Run
    Host[Host application] --> Run
    Run --> Action[Action]
    Action -->|changes content| Execute[session.execute]
    Action -->|changes the view| View[ViewState]
```

## Inside the application

The application in `src/app` is an ordinary host. It has no access to the inside of the editor, so
whatever it does, your application can do too.

```mermaid
flowchart TD
    Main[main.ts] --> Shared
    subgraph Shared["src/ui, also in the extension for VS Code"]
        Buttons[action-buttons]
        Notes[notes-panel]
        Commands["commands<br/>keys and buttons"]
        Find[find-bar] --> Commands
        Export[export-menu]
        Status[status-bar] --> Facts[document-facts]
        Help[help-list] --> Commands
    end
    Main --> Small["small-screen, screen-keyboard<br/>phones"]
    Main --> Details[details-panel] --> Facts
    Main --> Preferences["preferences<br/>colors, map, auto-save"]
    Main --> Files[document-files]
    Main --> Recovery[recovery]
    Main --> AutoSave["auto-save<br/>every few minutes"]
    AutoSave --> Files
    Main --> Drop["file-drop<br/>a file from outside"]
    Main --> Updates["updates<br/>newer versions"]
    Updates --> Worker["src/service-worker<br/>files kept on the device"]
    Files --> Place["document-place<br/>where saving writes to"]
    Linked["linked-file<br/>write into a file"] -.->|is a| Place
    Files --> Linked
    Files --> Access["file-access<br/>choose, read, download"]
    Files --> Codecs[codecs of src/formats]
    Files --> Question[question-dialog]
    Recovery --> Store["recovery-store<br/>one entry for each page"]
```

**Small screens** have no page of their own. `small-screen.ts` turns the toolbar into a menu and moves the buttons for the
view into it, and two short bars with the most frequent actions appear. Their buttons have the same `data-action` and
`data-command` attributes as all others, so nothing is programmed twice. `data-layout` tells the style sheet which layout it is.
`screen-keyboard.ts` tells it how much of the page a keyboard on the screen covers.

Left out of the picture are four small helpers: `icons`, `problems` for messages about files, `identity` for the version and commit, and `arrow-keys` for moving inside a bar and between
the areas of the window.

What the application adds to the actions of the editor, such as saving and finding, is one table of
commands in `main.ts`. Each has a name, its keys and a function. Keys, tooltips, buttons and the help are
all made from this table. The help lists the actions of the editor beside it, which it gets from
`editor.shortcuts`.

Saving knows only a `DocumentPlace`: something with a name that can be written to. Today this is always a file on the
device. A place on a server would be a second class with the same three members, and the rules of saving stay as they are.

### Installed, and without a connection

Three files make the application installable. `scripts/web-app.ts`, a plugin for Vite, adds them to the build:

| File                   | For                                                                           |
| ---------------------- | ----------------------------------------------------------------------------- |
| `manifest.webmanifest` | The browser: name, icons, and that `.braintornado` files belong to it         |
| `service-worker.js`    | Keeping all files on the device. It is compiled from `src/service-worker`     |
| `version.json`         | The running application, which compares itself with the version of the server |

```mermaid
sequenceDiagram
    participant Page as Running page
    participant Browser as Service worker
    participant Server
    Page->>Server: version.json?newest
    Server-->>Page: a newer version
    Page->>Browser: look for an update
    Browser->>Server: all files of the new version
    Server-->>Browser: complete
    Browser-->>Page: in use from the next start
    Page->>Page: show the notice with "Reload"
```

The service worker answers only for the files that it has in its list. Everything else goes to the server. A version of
which one file is missing is not used, so the old and the new version never mix. The development server has no
service worker; use `npm run build` and `npm run preview` to try this.

## Inside the extension for VS Code

The extension in `vscode/` is a second host. It uses the same editor, file format and bars, but leaves everything about
files to VS Code. It has two halves that can only send messages to each other:

```mermaid
flowchart LR
    File[("plan.braintornado")] <--> Text
    subgraph VSCode["VS Code"]
        Text["text document<br/>saving, undo, recovery"] <--> Provider["vscode/host<br/>diagram-provider"]
    end
    subgraph Page["Page in the tab"]
        Link["vscode/webview<br/>text-link"] <--> Session["session<br/>and editor"]
    end
    Provider <-->|"messages.ts<br/>whole texts"| Link
```

**The text counts.** VS Code has the text of the file in memory, and everything else follows from it:

1. An edit in the diagram changes the session. `text-link` writes the document as text and sends it.
2. `document-text` replaces the lines that differ. For VS Code this is an edit like any other: it is one undo step, and the
   tab shows that something is not saved.
3. When the text changes for another reason, the provider sends it to the diagram. This can be undo, a text editor beside
   it, Git, or another program. `text-link` carries out only what differs, as the command `apply-changes`, so the selection
   and the place stay.

An idea that was just added and has no title yet is not sent. So giving it up leaves no trace in the history of VS Code.

The page may load only its own files. Its content security policy forbids everything else, also connections.

## Inside the MCP server

The program in `mcp/` lets [AI assistants](assistants.md) edit files. It needs no editor and no browser, only the entrance
`src/headless.ts`:

```mermaid
flowchart LR
    Assistant -->|"one line of JSON"| Server["server.ts<br/>the protocol"]
    Server --> Tools["reading-tools.ts<br/>editing-tools.ts"]
    Tools --> Files["document-files.ts<br/>find, read, edit"]
    Files --> Engine["src/headless.ts<br/>session and formats"]
    Tools --> Outline["outline.ts<br/>ideas as text"]
```

- `server.ts` knows the protocol and nothing about ideas. Since version 2026-07-28 of MCP, every request stands for itself;
  older clients start with `initialize`. It answers both, and keeps nothing between two requests.
- `reading-tools.ts` and `editing-tools.ts` have the tools. With `tool.ts`, each describes its fields once; the description for the
  assistant, the check and the types come from that. To add a tool, add an entry.
- `document-files.ts` reads the file for every request. A tool gives it a list of edits. Each one sees what those before it have done,
  and the file is written once, after the last. If one fails, the file stays as it is. It also makes sure that nothing outside
  of the given folders is reached.
- `outline.ts` writes ideas as text, level by level from the top, until the answer is long enough.
- `ids.ts` shortens ids for the assistant, and finds the idea that a short one means.

The server does not know about VS Code, and the diagram does not know about the server. They meet only in the file.

## Errors and untrusted input

| Kind                          | Example                              | Treatment                                             |
| ----------------------------- | ------------------------------------ | ----------------------------------------------------- |
| A command that cannot be done | Move a branch into itself            | Returned as `{ ok: false, error }` with a stable code |
| A file that is wrong          | A cycle, a missing node, broken JSON | Diagnostics; the open document stays                  |
| A listener that fails         | An error in a host's callback        | Reported; the commit and other listeners go on        |
| A fault in the engine         | A handler that breaks the tree       | An exception, before anything is committed            |

Everything from outside is untrusted: files, the clipboard and recovered work. It is copied and checked
as data by `readDocument`, and reaches the page only as text. There is no place in the source that
turns content into HTML.

## How the rules are enforced

| Rule                                                                               | Checked by                      |
| ---------------------------------------------------------------------------------- | ------------------------------- |
| The core has no browser, packages or other parts                                   | `tsconfig/core.json` and ESLint |
| Layout, view state and formats work without a browser                              | `tsconfig/headless.json`        |
| A part imports only what its row in the rules allows, and only through `index.ts`  | `eslint.config.js`              |
| The package works outside this repository, and its headless part without a browser | `scripts/test-library.sh`       |
| The code quoted in these pages is the real code                                    | `tests/docs/docs.test.ts`       |

The import rules are a short list that is worth reading:

<!-- source: eslint.config.js -->

```js
part('formats', ['core'], ['markdown-it']),
part('geometry', []),
part('layout', ['core', 'geometry']),
part('view', ['core', 'geometry']),
part('renderer-svg', ['core', 'geometry', 'layout', 'view']),
part('interaction', ['core', 'geometry']),
part('editor', ['core', 'geometry', 'interaction', 'layout', 'renderer-svg', 'view']),
part('ui', ['core', 'editor', 'formats']),
part('app', ['core', 'editor', 'formats', 'ui']),
```
