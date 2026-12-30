# Document engine

`src/core` holds a document, changes it through commands, and can undo every change. It has no
dependencies and runs in browsers and Node.js alike. Code in this repository imports only from `src/core/index.ts`; other applications use
the [package](embedding.md).

```ts
import { createDocument, createSession } from 'brain-tornado';

const opened = createSession(createDocument('Product ideas'));
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

const unsubscribe = session.subscribe((event) => console.log(event.type, event.revision));

const result = session.execute(
  { type: 'add-child', parentId: session.document.rootId, node: { title: 'Architecture' } },
  { label: 'Add idea' },
);
if (result.ok) console.log('New node:', result.created[0]);

session.undo();
unsubscribe();
```

## Documents

A document is an ordered tree of ideas with exactly one root. Each idea has an `id`, a `title`,
optional `notes` and `metadata` (a JSON object), and a list of child IDs. That list is the only
record of the hierarchy; parents are derived from it.

`session.document` is an immutable snapshot with queries such as `get`, `parentOf`, `childrenOf`,
`ancestorsOf` and `descendantsOf`. A change creates a new snapshot, so an old one stays valid.
`findNodes(document, text)` finds ideas by title and notes, without regard to case and accents.
`toData()` returns plain data for saving, always in the same order for the same content.

Data from outside is checked and copied before use. Every rule of the tree is verified, and unknown
fields are rejected rather than silently dropped. A failure lists up to 100 issues with their nodes.
`readDocument` does this without opening a session.

## Commands

| Command            | Effect                                                             |
| ------------------ | ------------------------------------------------------------------ |
| `add-child`        | Adds an idea below a parent                                        |
| `insert-sibling`   | Adds an idea before or after another one                           |
| `update-node`      | Changes title, notes or metadata; `null` removes notes or metadata |
| `delete-branch`    | Removes an idea and everything below it                            |
| `move-branch`      | Moves an idea and everything below it                              |
| `move-branches`    | Moves several branches next to each other, in the given order      |
| `reorder`          | Changes the position among siblings                                |
| `insert-branch`    | Inserts a copy of external data, with new IDs                      |
| `duplicate-branch` | Inserts a copy with new IDs after the original                     |
| `batch`            | Runs several commands as one edit                                  |

**Positions.** An `index` is the position that the idea has among its siblings _after_ the command.
Moving the first of three siblings to the end is therefore index 2. Without an index, the idea goes
last. The root cannot be moved, deleted or duplicated, and has no siblings.

**All or nothing.** Commands in a batch see the effects of those before them. If one fails, the
whole batch is rejected and `error.step` tells which one. To refer to a new idea later in the same
batch, give it an `id`.

**Results.** Invalid commands return `{ ok: false, error }` with a stable `error.code`; they do not
throw. A command without a net effect succeeds with `changed: false` and leaves no trace.

## History

Each edit is one undo step, including a batch. Redo restores the same IDs. A new edit discards the
steps that could be redone; a rejected or ineffective command does not. The history keeps the
last 500 edits, and fewer when they changed more than 200,000 nodes in total. The latest edit can
always be undone.

Loading a document starts a new history. With `load(data, { unsaved: true })` it counts as unsaved,
for example after a crash. Saving is not an edit.

## Events

Listeners get one event for each change: `edit`, `undo`, `redo` or `load`. It contains the new and
previous snapshot, the revision and, except for `load`, the changed nodes.

- The change is complete before any listener runs. A listener that throws cannot revert it or keep
  others from being called; its error goes to the `onListenerError` option.
- A listener may run commands. They apply at once, and their events follow after all listeners have
  received the current event. `event.document` can therefore be older than `session.document`.

## Unsaved changes

`hasUnsavedChanges` is false again after undoing back to the saved content. Saving takes two steps,
because writing a file takes time in which the user may continue to edit:

```ts
const save = session.prepareSave();
await writeFile(save.document.toData());
save.confirm(); // edits made during the write still count as unsaved
```

## Limits

`DEFAULT_LIMITS` bounds the number of nodes (50,000) and the size of titles, notes, IDs, metadata
and history. Pass `limits` to `createSession` to change them. Tree depth has no limit of its own.
