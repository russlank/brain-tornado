# Server edition for testing

A small server that keeps documents, and a page with an editor for them. Open the page in two windows, and each shows what
the other one does. Programs without an editor can take part too.

![Two windows with the same plan for a summer party. Ice cream was added in the left one and shows in the right one.](../../docs/images/server-two-windows.png)

It has two purposes: to try out how BrainTornado works with a server, and to be read. The code is short, needs no package
beyond those of this repository, and follows the rules of [Documents on a server](../../docs/server.md), which has the
background.

**It is not for real use.** There are no users and no passwords, so it can be reached only from your own computer. It is
not part of the application, the container image or the package. See [What is missing](#what-is-missing).

- [Start](#start)
- [A tour](#a-tour)
- [How it works](#how-it-works)
- [Interface](#interface)
- [Files on the disk](#files-on-the-disk)
- [Read the code](#read-the-code)
- [Change it](#change-it)
- [What is missing](#what-is-missing)
- [When something goes wrong](#when-something-goes-wrong)

## Start

You need the source and Node.js, as the [developer guide](../../docs/development.md#first-steps) describes. In the folder
of the repository:

```sh
npm ci                # once
npm run dev:server    # then open http://localhost:5180
```

Ctrl+C stops it. Options come after `--`, for example `npm run dev:server -- --port 5190`:

| Option   | Purpose                                                              | Without it                         |
| -------- | -------------------------------------------------------------------- | ---------------------------------- |
| `--port` | The port of the address                                              | 5180                               |
| `--data` | The folder for the documents, seen from the folder of the repository | The folder `data` beside this page |

## A tour

**1. Two windows.** Open <http://localhost:5180>, and then the link "Open the same document again". Select an idea in one
window, press Tab and type. The idea appears in the other window. The keys of the
[editor](../../docs/editor.md#controls) work, except the one for notes. Selection and zoom
belong to each window. Open at most five in one browser.

**2. Undo.** Press Ctrl+Z in a window, and the other one follows. An undo travels like any other change. It takes back the
last edit, also when that came from the other window, because a session has one history.

**3. Without a connection.** Stop the server with Ctrl+C. Both windows say so, and you can go on editing. They count the
edits that wait. Start the server again, and they are sent.

**4. A conflict.** Stop the server once more. Rename **the same** idea differently in both windows, and start the server.
The window that is faster wins. The other one shows the winning title and tells that its own edit could not be repeated:

![The left window has renamed an idea. The right one shows that title too, with a message that one edit could not be repeated.](../../docs/images/server-conflict.png)

Try the same with two **different** ideas: then both edits stay.

**5. Another document.** Add `?document=my-plan` to the address of the page. A name has up to 50 small letters, digits
and hyphens. A document that does not exist begins with one idea, and gets a file with its first edit.

**6. A program without an editor.** Leave a window open, and add an idea from a terminal:

```sh
url=http://localhost:5180/api/documents/demo
root=$(curl -s $url | node -p 'JSON.parse(fs.readFileSync(0)).document.rootId')
curl -s $url/commands -H 'Content-Type: application/json' \
  -d '{"command":{"type":"add-child","parentId":"'$root'","node":{"title":"From the terminal"}}}'
```

To watch all changes go by, run `curl -N $url/events` in another terminal.

## How it works

Every window has a session of its own, and so does the server. The session of the server is the one that counts.

```mermaid
flowchart LR
    subgraph Page["Each window"]
        Editor["Editor"] <--> Session["Session<br/>a copy"]
        Session <--> Connection["Connection<br/>connection.ts"]
    end
    subgraph Server["Server, started by start.ts"]
        Api["Requests<br/>api.ts"] --> Shared["Session that counts<br/>shared-document.ts"]
        Shared -->|changes| Api
    end
    Program["Program<br/>without an editor"] -->|commands| Api
    Connection -->|"edits: POST"| Api
    Api -->|"changes: events"| Connection
    Shared --> File[("JSON file")]
```

The editor knows nothing about the server. `Connection` listens to the session of the page like any other listener, and
runs commands in it like any other code.

### An edit

An edit shows at once and is sent afterwards. The server confirms it when it is in the file:

```mermaid
sequenceDiagram
    actor User
    participant A as Window A
    participant Server
    participant File
    participant B as Window B

    User->>A: renames an idea
    A->>A: shows it, "Saving …"
    A->>Server: POST commands: apply-changes, origin of A
    Server->>Server: do the ideas look as A has seen them?
    Server-->>A: event with origin of A: ignored
    Server-->>B: event with origin of A
    B->>B: apply-changes, shows it
    Server->>File: writes document and revision
    Server-->>A: 200
    A->>A: "saved on the server"
```

- **Edits are sent one by one**, in the order in which they were made. The next one may build on the one before.
- **The origin** is a random text. The server sends it back with the changes, so a window recognizes its own.
- **Changes, not commands.** A window sends what has changed, with each idea before and after. So it does not matter
  whether a key, a drag or an undo was the reason. The [design decision](../../docs/decisions.md#changes-travel-between-sessions-not-commands)
  has more.

### When the connection breaks, or an edit does not fit

There is one answer to everything that can go wrong: get the document again, and repeat on it the edits that still wait.

```mermaid
stateDiagram-v2
    state "No connection: edits wait" as Away
    state "Document arrives: load it,<br/>repeat the waiting edits" as Take
    state "Connected: edits are sent,<br/>changes of others come in" as Connected
    [*] --> Away
    Away --> Take: connected
    Take --> Connected
    Connected --> Away: connection lost, try again after a second
    Connected --> Away: an edit does not fit, connect at once
```

An edit that no longer fits is dropped, and the page tells how many were lost. All others stay. The same happens with an
edit whose confirmation got lost on the way: it has already been made, so it does not fit a second time. It is then
counted as lost although it is there. That is why the message asks the user to look.

Getting the document again replaces the one in the editor. This also ends the history for undo in this window, and
selects the root.

## Interface

All addresses begin with `/api/documents/<name>`. Everything sent and received is JSON.

| Request                 | Answer                                                                |
| ----------------------- | --------------------------------------------------------------------- |
| `GET` the address       | The document and its revision                                         |
| `GET` with `/events`    | The same, and then the changes of every edit, for as long as you stay |
| `POST` with `/commands` | Runs a command, and answers when the result is in the file            |

### Read

```json
{
  "revision": 0,
  "document": {
    "documentId": "0gh2k66v9520mwdzmb4xzq",
    "rootId": "11fz6xktfxp0qvl5azgtio",
    "nodes": {
      "11fz6xktfxp0qvl5azgtio": { "id": "11fz6xktfxp0qvl5azgtio", "title": "demo", "children": [] }
    }
  }
}
```

`document` has the same form as in a [file](../../docs/formats.md) of the application, without the fields around it.

### Edit

The body of a request:

<!-- source: examples/server/api.ts -->

```ts
export interface EditRequest {
  readonly command: DocumentCommand;
  readonly expectedRevision?: number;
  /** Comes back with the changes, so that a client recognizes its own. */
  readonly origin?: string;
}
```

`command` is one of the [commands](../../docs/core.md#commands) of the document engine. For example:

```json
{
  "command": {
    "type": "add-child",
    "parentId": "11fz6xktfxp0qvl5azgtio",
    "node": { "id": "place", "title": "Place" }
  },
  "origin": "my-program"
}
```

The answer is the result of the session. `created` has the IDs of new ideas:

```json
{ "ok": true, "changed": true, "revision": 1, "created": ["place"] }
```

With `expectedRevision`, the command runs only if the document still has this revision. Use it when your command depends
on what you have read before. Otherwise you get this, and read the document again:

```json
{
  "ok": false,
  "error": { "code": "revision-conflict", "message": "The document has changed in the meantime." }
}
```

| Status | Meaning                                                                                            |
| ------ | -------------------------------------------------------------------------------------------------- |
| 200    | Done and stored                                                                                    |
| 400    | The request is not valid JSON, or `origin` is not a text                                           |
| 403    | The request comes from a page of another address                                                   |
| 404    | Nothing is at this address, or the name of the document is not allowed                             |
| 405    | Wrong method, for example `DELETE`                                                                 |
| 409    | `revision-conflict`: the document, or an idea in `apply-changes`, is no longer as you have seen it |
| 413    | More than 10 MB                                                                                    |
| 415    | The header `Content-Type: application/json` is missing                                             |
| 422    | The command is wrong; `error.code` has one of the [other codes](../../docs/core.md#errors)         |
| 500    | The server has a problem, for example a damaged file. The terminal shows more                      |

With 409 and 422, the body is a result with `ok: false`. With the other errors it is `{ "message": "…" }`. Nothing has
changed in any of these cases, except after a 500 while writing the file: the edit is then made, but not stored.

### Follow

`/events` uses [server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events), an answer that
does not end. Browsers read it with `EventSource`. First comes the document, and then one message for each edit:

```text
event: document
data: {"revision":0,"document":{…}}

event: changes
data: {"revision":1,"origin":"my-program","changes":[…]}
```

`changes` can be given to `apply-changes` as they are. For the edit above, they have two ideas, because the parent has the
list of its children:

```json
[
  { "nodeId": "place", "after": { "id": "place", "title": "Place", "children": [] } },
  {
    "nodeId": "11fz6xktfxp0qvl5azgtio",
    "before": { "id": "11fz6xktfxp0qvl5azgtio", "title": "demo", "children": [] },
    "after": { "id": "11fz6xktfxp0qvl5azgtio", "title": "demo", "children": ["place"] }
  }
]
```

A new idea has no `before`, and a deleted one has no `after`.

## Files on the disk

Each document is one file, `<name>.json`, with the same content as the answer to `GET`. The revision is stored too, so
that it goes on counting after a restart. To start from the beginning, stop the server and delete the folder.

A file is written completely under another name and then renamed. If the computer stops in the middle, the old file is
still there. Do not change a file while the server is running, because the server reads it only once.

## Read the code

Read the files in this order. Together they have fewer than 500 lines.

| File                                     | Job                                                              |
| ---------------------------------------- | ---------------------------------------------------------------- |
| [shared-document.ts](shared-document.ts) | The session that counts, and its file                            |
| [api.ts](api.ts)                         | Checks and answers requests, and sends changes to all who follow |
| [start.ts](start.ts)                     | Reads the options, starts the server and delivers the page       |
| [main.ts](main.ts), `index.html`         | The page with the editor and its messages                        |
| [connection.ts](connection.ts)           | In the page: sends edits, takes in those of others, tries again  |

Three places are worth a closer look.

**An edit is a few lines**, because the session checks everything about the command:

<!-- source: examples/server/api.ts -->

```ts
const { command, ...options } = body;
const result = document.session.execute(command, options);
// Only then may the client rely on it.
await document.save();
```

**No change can get lost between the document and the changes.** A session never waits, so nothing can happen between
sending the one and listening for the others:

<!-- source: examples/server/api.ts -->

```ts
// Nothing can come between these two, so no change is missing and none comes twice.
send('document', document.content);
const unsubscribe = document.session.subscribe((event) => {
```

**The page repeats edits with the same command** that takes in the edits of others:

<!-- source: examples/server/connection.ts -->

```ts
for (const changes of waiting) {
  // The listener above lets them wait again.
  if (!this.#session.execute({ type: 'apply-changes', changes }).ok) this.#lostEdits += 1;
}
```

## Change it

| You want to                                     | Change                                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| store documents in a database                   | `readStored` and `#write` in `shared-document.ts`, and the path in `api.ts` |
| add an address, for example a list of documents | the function that `createApi` returns in `api.ts`                           |
| ask who somebody is                             | the same place, before the document is opened                               |
| show more in the page                           | `main.ts`; options of the editor are in [editor.md](../../docs/editor.md)   |
| use another kind of connection                  | `follow` in `api.ts`, and `#connect` and `#post` in `connection.ts`         |

Restart the server after a change of `api.ts`, `shared-document.ts` or `start.ts`. For the page, load it again.

Two groups of tests belong to the example:

```sh
npx vitest run tests/server                                     # the interface and the files
npm run test:browser -- --project=editor-chromium server.spec   # two windows, conflicts, a server that is away
```

## What is missing

Before anything like this could serve other people, it would need at least:

- users, and rules about who may read and change what
- HTTPS, and a limit for the number of requests
- a way to close documents that nobody uses; here they stay in memory
- storage with backups, and a plan for more than one server: each document must have exactly one session that counts
- an undo for each person; here, Ctrl+Z also takes back what came from the other window
- a better answer to conflicts than dropping an edit

The page has the diagram with its keys, but not the toolbar, notes, files or search of the application.

## When something goes wrong

| You see                                          | Reason and remedy                                                                                 |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `listen EADDRINUSE` in the terminal              | The port is in use, perhaps by a server that still runs. Stop it, or choose another with `--port` |
| The page says "No connection" and stays so       | The server is not running, or the name of the document is not allowed, such as `My_Plan`          |
| The same, with a syntax error in the terminal    | The file of this document is damaged. Repair or delete it                                         |
| Edits stay at "Saving …", with many windows open | A browser makes only six connections to one address, and each window keeps one. Close some        |
| `curl` answers 415                               | Add `-H 'Content-Type: application/json'`                                                         |
| An edit of the code has no effect                | Load the page again, or restart the server; neither happens by itself                             |
