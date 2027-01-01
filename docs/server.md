# Documents on a server

The application needs no server, and the one that is released has none. This page is for you if you want to build one, or
a program that works with a document on it. It shows which parts are ready, how they fit together, and what you have to
add. A small server [for trying things out](#try-it-on-your-computer) is among the examples.

- [Try it on your computer](#try-it-on-your-computer)
- [What is ready, and what is not](#what-is-ready-and-what-is-not)
- [The idea](#the-idea)
- [Keep a document in your own storage](#keep-a-document-in-your-own-storage)
- [Edit a document that lives on a server](#edit-a-document-that-lives-on-a-server)
- [Connect an editor](#connect-an-editor)
- [Rules that keep work safe](#rules-that-keep-work-safe)

## Try it on your computer

With the [source](development.md#first-steps) on your computer, start the server edition for testing:

```sh
npm ci
npm run dev:server
```

Open <http://localhost:5180> in two windows and edit in both. Each window shows the edits of the other one. To see more:

- **A conflict:** stop the server with Ctrl+C. Rename the same idea differently in both windows, and start the server again.
  One edit stays, and the other window tells that its edit could not be repeated.
- **A restart:** everything that was confirmed is still there. The documents are files in the folder `data` beside
  the files below. Delete it to start from the beginning.
- **Another document:** add `?document=my-plan` to the address of the page.
- **A program without an editor:** leave a window open and send a command from a terminal:

```sh
url=http://localhost:5180/api/documents/demo
root=$(curl -s $url | node -p 'JSON.parse(fs.readFileSync(0)).document.rootId')
curl -s $url/commands -H 'Content-Type: application/json' \
  -d '{"command":{"type":"add-child","parentId":"'$root'","node":{"title":"From the terminal"}}}'
```

**It is only for testing.** There are no users and no passwords, so it can be reached only from your own computer. It is
not part of the application, the container image or the package. The page has the diagram with its keys, but not the
toolbar, notes, files or search of the application. Undo also takes back edits of the other window, because a session has
one history.

| File in [examples/server](../examples/server) | Job                                                              |
| --------------------------------------------- | ---------------------------------------------------------------- |
| `start.ts`                                    | Starts the server and delivers the page                          |
| `api.ts`                                      | Answers requests, and sends changes to all who follow a document |
| `shared-document.ts`                          | The session that counts, and its file                            |
| `connection.ts`                               | In the page: sends edits, takes in those of others, tries again  |
| `main.ts`, `index.html`                       | The page with the editor                                         |

## What is ready, and what is not

| Ready in the package                                     | For you to add                                         |
| -------------------------------------------------------- | ------------------------------------------------------ |
| The document engine without a browser                    | The server, its addresses and the connection           |
| Checks of everything that comes from outside             | Who may do what, and how large a request may be        |
| Revisions, to recognize outdated requests                | One session for each open document, and when it closes |
| Changes as plain data, which another session can take in | Sending them, and trying again after an error          |
| Saving that allows for slow storage                      | The storage                                            |

People typing in the same document at the same moment is a larger step. Merging two changes of one idea, showing where
others are, and an undo for each person are not prepared here.

Programs without a browser import from `brain-tornado/headless`. It has the engine and the file formats, but not the
editor, so a Node.js project needs no types of a browser.

## The idea

A session is the same object everywhere. In the browser it belongs to the page. On a server, the session of the server is
the one that counts, and all others are copies.

```mermaid
flowchart LR
    subgraph Browser
        Editor <--> Copy[Session: a copy]
    end
    subgraph Server
        Main[Session: the one that counts]
    end
    Tool[Program without an editor]
    Copy -->|changes| Main
    Main -->|changes| Copy
    Tool -->|commands| Main
    Main -->|"document, save, confirm"| Storage[(Storage)]
```

Sessions work at once and never wait. Waiting happens only between them: on the way to the server and to the storage.
So typing stays as fast as without a server, and nothing can come between checking a command and applying it.

## Keep a document in your own storage

Store the revision together with the document. After a restart, the session goes on counting from there:

```ts
import { createSession } from 'brain-tornado/headless';

const stored = await storage.read(id); // your own code
const opened = createSession(stored.data, { revision: stored.revision });
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

let savedRevision = session.revision;
let lastSave = Promise.resolve();
function save(): Promise<void> {
  const next = lastSave.then(async () => {
    const pending = session.prepareSave();
    if (pending.revision === savedRevision) return;
    await storage.write(id, { data: pending.document.toData(), revision: pending.revision });
    savedRevision = pending.revision;
    pending.confirm(); // what was edited during the write still counts as unsaved
  });
  lastSave = next.catch(() => undefined); // an error must not stop the saves after it
  return next;
}
```

The function compares revisions, and not `hasUnsavedChanges`. That is `false` again after an edit and its undo, but the
revision has grown by two, and a restart must not give these numbers to other changes.

Writes wait for each other, so an older one can never end last and replace newer work. If several programs write into the
same storage, let it also refuse a write when its revision is not the one that was last read or written.

## Edit a document that lives on a server

A program without an editor sends [commands](core.md#commands). They are plain data, and the session checks them
completely, so a wrong one gets an answer and does no harm:

```ts
const { command, expectedRevision } = JSON.parse(body); // checked by the session
const result = session.execute(command, { expectedRevision, origin: clientId });
if (result.ok) await save();
respond(result); // { ok: true, revision, created } or { ok: false, error }
```

With `expectedRevision`, the command runs only if nobody has changed the document since the program has read it. Otherwise
the error is `revision-conflict`. The program then reads the document again and decides whether its command still makes
sense. `undo`, `redo`, `withdraw` and `load` know `expectedRevision` too. Use it for `undo` in particular: a session
has one history, and without it a program could take back the edit of somebody else.

## Connect an editor

An editor needs a session in its own page. It already has changed something when the server hears of it, so it sends
the changes and not the command. Every event has them, also those of undo and redo:

```ts
session.subscribe((event) => {
  if (event.type === 'load' || event.origin === 'server') return;
  send({ changes: event.changes }); // one after the other, in this order
});
```

The other side takes them in with a command. It works in both directions, and it does not matter which command, undo or
redo has made the changes:

```ts
const result = session.execute({ type: 'apply-changes', changes }, { origin: 'server' });
```

A change has an idea as it was before and as it is after. The idea must still be as it was before. Two people who edit
**different** ideas therefore do not disturb each other. If both have changed **the same** idea, the second change is
refused with `revision-conflict`, and nothing is lost without notice. Adding, moving or deleting an idea also changes
its parent, because the parent has the list.

```mermaid
sequenceDiagram
    participant A as Session of A
    participant Server
    participant B as Session of B
    A->>A: rename "Tools"
    A->>Server: changes
    Server->>Server: apply-changes: fits
    Server-->>B: changes
    B->>B: apply-changes: fits
    B->>B: rename "Helpers"
    Note over A,B: meanwhile, A renames "Helpers" too
    A->>Server: changes
    B->>Server: changes
    Server-->>B: revision-conflict
    B->>Server: read the document
    Server-->>B: document and revision
    B->>B: load
```

The simple answer to a conflict is `session.load`, as in the picture. It drops the edit that was refused, so tell the
user about it.

Each session counts its own revisions. A client that wants to use `expectedRevision` on the server therefore keeps the
number that came from the server beside its session.

## Rules that keep work safe

- **Answer after saving.** If the server confirms a change and stops before it is stored, the change is gone, and after
  the restart its revision number is used again for something else.
- **One session for each document on the server.** With two, each would be right on its own, and they would overwrite
  each other in the storage.
- **Do not send a change again blindly.** If the answer was lost, the change may have arrived. Read the document first.
  With `expectedRevision`, or an `id` of your own for a new idea, sending a command twice does no harm.
- **Use the same [limits](core.md#limits) on both sides.** Otherwise one side refuses what the other has accepted.
- **Limit the size of requests** before you read them. The engine limits the document, not the message.

[api.ts](../examples/server/api.ts) and [connection.ts](../examples/server/connection.ts) follow these rules.
[several-sessions.test.ts](../tests/core/several-sessions.test.ts) plays all this through, with two clients, slow storage
and a restart.
