# Architecture

This document describes the structure and the decisions behind it.

## Principles

- **One authoritative document.** The diagram, its geometry and all text formats are derived from
  the document and never hold their own copy of the content.
- **Headless core.** The document engine knows nothing about browsers, SVG, files or Markdown.
- **One way to change data.** Every document change is a command run in a transaction. A failed
  command changes nothing.
- **Local-first.** Editing needs no account, server or network connection.

## Parts

| Part         | Folder              | Responsibility                                                          | State                                  |
| ------------ | ------------------- | ----------------------------------------------------------------------- | -------------------------------------- |
| Core         | `src/core/`         | Document model, commands, transactions, history, session, change events | Complete, see [core.md](core.md)       |
| Geometry     | `src/geometry/`     | Points, sizes and rectangles                                            | Complete                               |
| Layout       | `src/layout/`       | Positions from tree structure and measured sizes; line breaking; no DOM | Complete                               |
| View state   | `src/view/`         | Selection, collapsed branches and camera, for each view; no DOM         | Complete                               |
| SVG renderer | `src/renderer-svg/` | Scene, text measurement, hit testing                                    | Complete, with SVG export              |
| Interaction  | `src/interaction/`  | Pointer and keyboard input translated into actions                      | Complete                               |
| Editor       | `src/editor/`       | Connects the parts; the embedding API                                   | Complete, see [editor.md](editor.md)   |
| Formats      | `src/formats/`      | JSON and Markdown codecs with diagnostics                               | Complete, see [formats.md](formats.md) |
| Application  | `src/app/`          | Shell, menus, dialogs, search field, files, recovery                    | Complete                               |

```mermaid
flowchart TD
    App[Application or other host] --> Editor[Editor]
    Editor --> Interaction[Interaction]
    Editor --> Renderer[SVG renderer]
    Editor --> View[View state]
    Interaction --> View
    Renderer --> Layout[Layout]
    Renderer --> View
    View --> Core[Headless core]
    Layout --> Core
    App --> Formats[JSON and Markdown codecs]
    Formats --> Core
```

An arrow means "may depend on". Every part may also use the core and, except for the application, the
geometry. Nothing points out of the core. ESLint enforces these rules: a part can import only the
`index.ts` of the parts that it may use.

A change flows in one direction. Input becomes an action, the action changes the view state or runs a
command, and the editor schedules one redraw from the result. The renderer never changes either.

### Inside the core

The core has three layers, and each may import only from those after it:

1. `session/`: the open document over time. `DocumentSession` coordinates `History` (undo and redo)
   and `Publisher` (event delivery).
2. `commands/`: one edit. `run-command.ts` runs it, `handlers.ts` has one handler for each command,
   `checks.ts` the shared preconditions, and `Draft` collects changes until they are committed.
3. `model/`: the document itself, its rules, and reading it from untrusted data.

A new command needs its type in `commands/types.ts` and its handler in `handlers.ts`; the compiler
reports a missing handler. History, events and session need no change, because they work with
changed nodes and not with commands.

### Inside the editor

`Editor` only connects parts and schedules drawing. What the user can do is spread over small files:

- `actions.ts`: one table of named actions with their label, availability and effect. Keys, buttons
  and host applications all use it, so they cannot behave differently. `default-keys.ts` binds keys.
- `title-editor.ts` is the text field; `title-edits.ts` decides what its text does to the document.
- `branch-move.ts` turns a drag into a preview and one command; `src/interaction/branch-drag.ts`
  recognizes the gesture and `src/layout/drop-place.ts` finds the place.
- `clipboard.ts` copies, cuts and pastes.

A new action needs an entry in `actions.ts` and, if wanted, a key and a button with `data-action`.

## State ownership

| State        | Examples                                                 | Owner                        | Saved |
| ------------ | -------------------------------------------------------- | ---------------------------- | ----- |
| Document     | Ideas, notes, hierarchy, order                           | Document session in the core | Yes   |
| Presentation | Layout preference, persistent colors                     | Document                     | Yes   |
| View         | Selection, collapsed branches, zoom, an edit in progress | One editor view              | No    |
| Render cache | Sizes, positions, SVG elements                           | One renderer                 | No    |

View changes such as zooming or collapsing are not document edits and do not enter the undo history.

## Decisions

### One package with enforced boundaries

The repository is one npm package with a folder for each part, not a monorepo. Separate packages would add versioning and build work without a benefit. The boundary that
matters most is checked by tools, not only by convention:

- `tsconfig.headless.json` compiles geometry, layout and view state without the DOM library.
- `tsconfig.core.json` compiles `src/core` without the DOM library and rejects imports from other
  source folders.
- `scripts/test-library.sh` packs the library and uses it in a separate project, in the browser build
  and in Node.js.
- ESLint rejects package imports in `src/core`, imports from a lower to a higher core layer, and
  imports from outside that bypass `src/core/index.ts`.

Splitting the core into its own package later is then mostly a matter of moving files.

### The library is compiled, not bundled

`npm run build:library` runs only the TypeScript compiler. That gives modules and types with the same
structure as the source, which bundlers can reduce to what is used, and needs no second build
configuration. All public names come from one entry, `src/index.ts`. Separate entries for the core and
the formats would let an application avoid markdown-it, but bundlers already leave out unused modules.

### Toolchain

TypeScript in strict mode, Vite, npm with a lockfile, Vitest for tests without a browser, and
Playwright for tests in a real browser. All versions are exact. These are widely used tools that
build a static site without custom scripts.

TypeScript stays on 6.0 for now: the current `typescript-eslint` release does not support 6.1 or
later.

### Relative asset URLs

The build uses relative URLs so that one build works at a domain root and in a subfolder.

### Immutable nodes in a table

Nodes are stored by ID, and each lists its children. Looking up and changing a node is simple, moving
a branch changes only the parents involved, and deep trees need no recursion. A nested tree would
match the picture more directly but makes every lookup and move a search.

Nodes are frozen, and an edit replaces the affected ones. Views can keep a snapshot without copying
it, and nobody can change the document except through commands. The cost is that every edit copies
the node table and checks the whole tree. That took about 0.2 ms for 1,000 nodes and 11 to 14 ms for
50,000 (Node.js 26 on the development machine), so a more complex structure is not justified.

### Undo by recorded changes

A command produces a list of nodes before and after the edit. Applying the list restores the result,
applying it reversed undoes it, and events carry the same list. One mechanism therefore serves all
commands, and no command needs its own undo code. Redo repeats the recorded result and not the
command, so generated IDs stay the same. Unchanged nodes are shared, which keeps the history small.

### Events from listeners are queued

A command run inside a listener is applied at once, but its event waits. Rejecting such commands
would lose input, for example text that is committed because the view removes the text field.
Delivering the event immediately would show later listeners the changes in the wrong order.

### Tree layout with a band for each branch

Every branch gets a horizontal band as high as its content, and children start right after their
parent. Overlaps are impossible by construction, which matters more here than using every gap. A node
also stays in place when its own branch grows or is collapsed. Algorithms that interlock branches
need less height but lose both properties.

### Redraw everything, touch only what differs

Each redraw computes the whole layout and compares it with the existing SVG elements. Tracking which
nodes a change could affect would be faster but is easy to get wrong, because one long title can move
the entire diagram. Measured in headless Chromium on the development machine: 1,000 ideas appear in
about 60 ms, and an edit including the wait for the next frame takes about 21 ms.

### Text measured with a canvas

Titles are measured with a canvas, which causes no layout work in the page. Drawing and measuring both
use `text-rendering: geometricPrecision`. Without it, Chromium rounds glyph sizes at each zoom level,
and Arabic text became 3 % wider than measured.

### Focus on the diagram, not on its nodes

The SVG is the only focusable element and names the active node with `aria-activedescendant`. Nodes
can therefore be moved and redrawn without losing the keyboard focus.

### Keys are bound to the focused diagram

Listening on the whole page would be simpler but would take keys from text fields, from other editors
and from the host. A key is taken only when its action is available. That gives Tab two roles
without a trap: it adds a child while an idea is selected, and otherwise moves the focus.

### A text field above the diagram for titles

Editing inside SVG would need its own caret, selection, clipboard and input method support. An HTML
text field has all of it. It is placed over its node in each redraw and is never smaller than
85 % of the normal text size, so it stays readable when zoomed out.

### Adding an idea and naming it is one step

The idea is added at once, so the user sees its place, and its title follows. When the title is
committed, the untitled idea is undone and added again with the same ID and the title. The
alternative, joining history entries, would make the history of the core more complex for one use.

### The application uses no UI framework

The shell is a toolbar, a notes field, a menu and a dialog, in plain TypeScript and HTML. The diagram
manages its own elements, so a framework would manage only a few buttons and would be a large
dependency for that. This can change later without touching the editor, because the shell is just one
host of its API.

### Style inside the SVG

The style sheet is part of the SVG element. A host needs no extra file. All class names start with `bt-` to stay out of the way of the page.

### markdown-it as the Markdown parser

Markdown has too many special cases for a parser of our own. Of three widely used parsers, markdown-it
was the only one that read every tested input quickly or failed at once. A list with 1,000 levels took
29 ms, against 1.3 s with marked and more than 12 s with mdast-util-from-markdown, which also needed more than 12 s for two of ten hostile inputs. It is the only runtime dependency, is used only in
`src/formats/markdown`, and accounts for about two thirds of the application's script.

### Notes keep their Markdown source

Imported paragraphs, tables and code become notes exactly as they are written. Converting them to
plain text would lose content, and there is no other place for it. Exported notes are block quotes,
because any other form could be mistaken for ideas or titles when the file is read again.

### Export draws from the same scene

The live diagram and the SVG export share the layout, line breaks and colors in `scene.ts`,
`title-sizer.ts` and `style.ts`, so they cannot drift apart. The export creates its own elements
instead of copying the live ones and removing controls, because a forgotten removal would go
unnoticed. It uses plain attributes and fixed light colors, which more programs understand than CSS
variables. Each line states its measured width, so that text stays in its box when the font is missing.

### Recovery is not saving

While a document has unsaved changes, the application keeps a copy in the local storage of the browser
and offers it when the page is opened again. The copy is removed when the document is saved or given
up, and restored work still counts as unsaved. A file therefore remains the only thing that the user
has to look after.

Every page has its own entry and holds a [Web Lock](https://www.w3.org/TR/web-locks/) with its name.
The browser releases the lock however the page ends, so an entry without a lock was left behind. A
time stamp that open pages renew would need a guess when a page counts as gone. Without locks, which
browsers offer only on secure pages (HTTPS or localhost), there is no recovery.

### Files are downloads

Saving downloads a file, which works in every browser. Writing directly to the opened file needs an
interface that not all browsers have, and can be added to `file-access.ts` later.

A chosen file is read and checked before the user is asked about unsaved changes, so a wrong file never
leads to that question. When several documents are requested, only the last request counts.
