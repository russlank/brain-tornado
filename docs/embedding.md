# Embedding

Other applications can use the editor, or only the document engine, as a package. The complete public
API is what [src/index.ts](../src/index.ts) exports, with the part for programs without a browser in
[src/headless.ts](../src/headless.ts); everything else can change without notice.

## Installing

The package is not in the npm registry. Download `brain-tornado-<version>.tgz` from the
[releases](https://github.com/russlank/brain-tornado/releases) and install the file:

```sh
npm install ./brain-tornado-<version>.tgz
```

Or build the file yourself:

```sh
npm pack                                                   # in this repository; builds the library first
npm install ../brain-tornado/brain-tornado-<version>.tgz   # in the other application
```

It consists of JavaScript modules with TypeScript types. Applications need a bundler, or an import map
in the page, because the package imports markdown-it.

## A minimal host

```ts
import { createDocument, createSession, Editor } from 'brain-tornado';

const opened = createSession(createDocument('Product ideas'));
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

// The container needs a width and height of its own.
const editor = new Editor(document.querySelector('#diagram')!, session);
```

A third argument has the options. All of them can be left out:

| Option        | Purpose                                                                       |
| ------------- | ----------------------------------------------------------------------------- |
| `label`       | Name of the diagram for screen readers                                        |
| `fontFamily`  | Font of the titles                                                            |
| `onRejected`  | Gets the error when an edit was refused, to tell the user why                 |
| `onShowNotes` | Opens your field for [notes](editor.md#notes)                                 |
| `onMessage`   | Gets what the user should know about an action, such as deleted hidden ideas  |
| `onChooseTag` | Gets the [tag](editor.md#tags-and-filter) whose label was clicked             |
| `map`         | Shows a [small map](editor.md#map) while a part of the diagram is out of view |
| `keys`        | Replaces the [keys](editor.md#controls)                                       |

[examples/embedding](../examples/embedding/main.ts) is a complete page with two independent editors
and buttons of its own. Run `npm run dev` and open `/examples/embedding/index.html`. [All examples](../examples/README.md) have a page of their own.

![Two editors on one page, each with its own buttons and its content as Markdown below.](images/embedding.png)

## Who does what

```mermaid
sequenceDiagram
    participant Host as Your code
    participant Session
    participant Editor
    actor User

    Host->>Session: createSession(document)
    Host->>Editor: new Editor(container, session)
    Host->>Session: subscribe(listener)
    User->>Editor: types a title
    Editor->>Session: execute(command)
    Session-->>Editor: event: draw
    Session-->>Host: event: for example update a list
    Host->>Session: execute(command)
    Session-->>Editor: event: draw
    Session-->>Host: event
    Host->>Editor: dispose()
```

Your code and the user are equal: both change the document only through the session.

| Task                                             | Done by                              |
| ------------------------------------------------ | ------------------------------------ |
| Editing on the diagram, keys, clipboard          | `Editor`, see [editor.md](editor.md) |
| Content, commands, undo, change events           | Session, see [core.md](core.md)      |
| Converting to and from JSON and Markdown         | Codecs, see [formats.md](formats.md) |
| Buttons, dialogs, a field for notes              | The host, with `run` and `canRun`    |
| Loading and storing files, or saving to a server | The host, with codecs and a session  |

A host that keeps the document on a server could do it like this. `upload` stands for your own code:

```ts
async function save() {
  if (!editor.commitText()) return; // the title being typed was refused
  const save = session.prepareSave();
  const encoded = jsonCodec.encode(save.document);
  if (!encoded.ok) return;
  await upload(encoded.text);
  save.confirm(); // only now the changes count as saved
}
```

- **Editing from the host.** Run commands with `session.execute`. Every editor on that session follows,
  and the user can undo the change.
- **Following changes.** `session.subscribe` reports changes of the document and `editor.view.subscribe`
  those of selection, camera and collapsed branches. Both return a function that ends the subscription.
- **Moving the view.** `editor.view.setCamera({ x, y, scale })` copies the values. It throws a `RangeError` if they are
  not finite or the scale is not above 0. What `view` returns is frozen, so use its methods to change something.
- **Saving.** Call `editor.commitText()` first, so that a title being typed is included. Then write
  `session.prepareSave().document` and confirm, as described under
  [unsaved changes](core.md#unsaved-changes).
- **On a server.** [Documents on a server](server.md) has more about storage, conflicts and several sessions, and
  [an example](../examples/server/README.md) to try.
- **Another document.** `session.load(data)` replaces the document in the same editor.
- **Several editors.** Editors with their own sessions are independent. Editors that share a session show
  the same document, each with its own selection and zoom.
- **Removing.** `editor.dispose()` keeps a title being typed, then removes the diagram, all listeners
  and its subscriptions. A title that is refused, for example because it is too long, is lost. Call
  `editor.commitText()` first if you want to prevent that. The session stays usable, for example for a
  new editor. End your own subscriptions yourself.

## Without a browser

The document engine and the codecs also work in Node.js. Import them from `brain-tornado/headless`, which leaves out the
editor. TypeScript then needs no types of a browser.

```ts
import { jsonCodec, markdownCodec } from 'brain-tornado/headless';

const decoded = markdownCodec.decode(await readFile('plan.md', 'utf8'));
if (decoded.ok) {
  const encoded = jsonCodec.encode(decoded.document);
  if (encoded.ok) await writeFile('plan.braintornado', encoded.text);
}
```

## Requirements

The editor needs a browser with `light-dark()` in CSS, that is Chrome or Edge 123, Firefox 120,
Safari 17.5, or later. A page with a Content Security Policy must allow inline styles.
