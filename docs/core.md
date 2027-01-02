# Document engine

`src/core` holds a document, changes it through commands, and can undo every change. It has no
dependencies and runs in browsers and Node.js alike. Code in this repository imports only from
`src/core/index.ts`; other applications use the [package](embedding.md).
[Architecture](architecture.md#inside-the-core) shows how it is built.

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
optional `notes`, `metadata` (a JSON object) and `references`, and a list of child IDs. That list is the only
record of the hierarchy; parents are derived from it.

`session.document` is an immutable snapshot with queries such as `get`, `parentOf`, `childrenOf`,
`ancestorsOf` and `descendantsOf`. A change creates a new snapshot, so an old one stays valid.
`branchesData(ids)` returns a plain copy of some branches, for `insert-branches` here or in another document.
`readingOrder()` gives all IDs from top to bottom, as in an outline, and `references()` follows the same order.
`toData()` returns plain data for saving, always in the same order for the same content.

```mermaid
flowchart LR
    Data[Untrusted data] -->|"readDocument, createSession, load"| Check{Valid?}
    Check -->|no| Issues[List of issues]
    Check -->|yes| S1[Snapshot 1]
    S1 -->|command| S2[Snapshot 2]
    S2 -->|command| S3[Snapshot 3]
    S3 -->|"toData()"| Plain[Plain data]
```

A new snapshot shares all unchanged ideas with the one before it.

### Search and tags

`readQuery` reads what somebody has typed, and `findItems` finds it in titles, notes and labels of references. Case and accents make
no difference. Each match is an idea, `{ nodeId }`, or a reference, `{ fromId, toId }`. `ideasOf` makes ideas of both:

```ts
const query = readQuery('#food plan -#done');
if (query.problem) console.log(query.problem); // for example, a regular expression with a mistake
const items = findItems(session.document, query, { notes: false }); // not in notes
const ids = ideasOf(items);
```

| Part              | Meaning                         |
| ----------------- | ------------------------------- |
| `plan`            | Contains this text              |
| `"summer plan"`   | Contains these words together   |
| `#food`           | Has exactly this tag            |
| `#food\|#garden`  | Has one of these tags           |
| `/20\d\d/`        | Matches this regular expression |
| `-` before a part | Must not be there               |

All parts must match, in the title and the notes together. Regular expressions that could take very long, such as `/(a+)+/`, are refused
with a `problem`.

Tags are part of the text and not a field of their own. `tagsOf(text)` lists those of a text, and `tagsInUse(document)` all of a document, the
most used ones first.

### References

**References** connect two ideas anywhere in the tree. Each is stored at the idea where it starts, as
`{ toId, arrows, label }`, where `arrows` is `'none'`, `'end'` or `'both'`, and the `label` is optional text. There is at most one between two ideas,
whichever way it goes, and none from an idea to itself. The snapshot finds them from both sides:

```ts
const { document } = session;
document.referencesOf(id); // all that start or end at this idea, as { fromId, toId, arrows, label }
document.referenceBetween(a, b); // the one between two ideas, in either direction
document.hasReferences; // whether there are any
for (const { fromId, toId } of document.references()) draw(fromId, toId);
```

Data from outside is checked and copied before use. Every rule of the tree is verified, and unknown
fields are rejected rather than silently dropped. A failure lists up to 100 issues with their nodes.
`readDocument` does this without opening a session.

## Commands

| Command              | Effect                                                               |
| -------------------- | -------------------------------------------------------------------- |
| `add-child`          | Adds an idea below a parent                                          |
| `insert-sibling`     | Adds an idea before or after another one                             |
| `update-node`        | Changes title, notes or metadata; `null` removes notes or metadata   |
| `delete-branch`      | Removes an idea and everything below it                              |
| `move-branch`        | Moves an idea and everything below it                                |
| `move-branches`      | Moves several branches next to each other, in the given order        |
| `reorder`            | Changes the position among siblings                                  |
| `insert-branches`    | Inserts copies of external branches next to each other, with new IDs |
| `duplicate-branches` | Inserts copies with new IDs, each after its original                 |
| `set-reference`      | Connects two ideas, or changes the reference between them            |
| `remove-reference`   | Removes the reference between two ideas, whichever way it goes       |
| `batch`              | Runs several commands as one edit                                    |
| `apply-changes`      | Repeats changes from another session of the same document            |

**Positions.** An `index` is the position that the idea has among its siblings _after_ the command.
Moving the first of three siblings to the end is therefore index 2. Without an index, the idea goes
last. The root cannot be moved, deleted or duplicated, and has no siblings.

**References** follow the ideas. When `set-reference` comes without a `label`, a known reference keeps the one it has; an
empty label removes it. Deleting an idea removes the references that lead to it, in the same undo
step, and moving keeps them. A copy keeps the references between the copied ideas and leaves out the others.
This is why both commands for copies take all branches at once: copied one by one, they would lose the references from one
to the other.

```ts
const branches = session.document.branchesData(['a', 'b']);
session.execute({ type: 'insert-branches', parentId: 'c', branches });
```

**All or nothing.** Commands in a batch see the effects of those before them. If one fails, the
whole batch is rejected and `error.step` tells which one. To refer to a new idea later in the same
batch, give it an `id`.

```ts
const { rootId } = session.document;
session.execute(
  {
    type: 'batch',
    commands: [
      { type: 'add-child', parentId: rootId, node: { id: 'risks', title: 'Risks' } },
      { type: 'add-child', parentId: 'risks', node: { title: 'Too little time' } },
    ],
  },
  { label: 'Add risks' },
); // two new ideas, one undo step, one event
```

**Changes from another session.** The `changes` of an [event](#events) are plain data. `apply-changes` repeats them in
another session, for example on a server, with the same IDs. Each idea must still be as it was before the change; otherwise
the error is `revision-conflict`, and nothing has changed. It cannot be part of a batch.
[Documents on a server](server.md) shows how to use it.

**Revisions.** `session.revision` counts every change. With `{ expectedRevision }`, a method does nothing when the document
has changed since: `execute` and `load` return the error `revision-conflict`, and `undo`, `redo` and `withdraw` return
`false`. The count starts at 0, or at the `revision` that you give to `createSession`.

**Results.** Invalid commands return `{ ok: false, error }` with a stable `error.code`; they do not
throw. A command that changes nothing, such as moving an idea to where it already is, succeeds with
`changed: false`. It adds no undo step and sends no event.

### Errors

`error.message` is a sentence for people, and `error.code` is for programs. `error.nodeId` names the idea in question, if
there is one.

| `error.code`           | Reason                                                                            |
| ---------------------- | --------------------------------------------------------------------------------- |
| `invalid-command`      | The command does not exist, or a part of it is missing or wrong                   |
| `invalid-content`      | A title, notes or other content is not allowed, for example because of its length |
| `invalid-document`     | The result, or a document to load, breaks a rule; `error.issues` lists which      |
| `limit-exceeded`       | There would be more ideas or references than the [limits](#limits) allow          |
| `unknown-node`         | The idea does not exist                                                           |
| `duplicate-id`         | The ID for a new idea is already in use                                           |
| `id-generation-failed` | The function for new IDs did not return one that can be used                      |
| `root-operation`       | This is not possible with the root, for example deleting it                       |
| `move-into-own-branch` | An idea cannot move below itself                                                  |
| `self-reference`       | An idea cannot refer to itself                                                    |
| `index-out-of-range`   | There is no such position among the siblings                                      |
| `revision-conflict`    | The document, or an idea in `apply-changes`, has changed in the meantime          |

## History

Each edit is one undo step, including a batch. Redo restores the same IDs. A new edit discards the
steps that could be redone; a command that fails or changes nothing does not. The history keeps the
last 500 edits, and fewer when they changed more than 200,000 nodes in total. The latest edit can
always be undone.

An entry of the history holds the changed ideas before and after the edit. Undo applies them backwards,
whatever the command was:

| After            | Can be undone | Can be redone |
| ---------------- | ------------- | ------------- |
| edits A, B and C | A, B, C       | none          |
| undo             | A, B          | C             |
| undo             | A             | B, C          |
| redo             | A, B          | C             |
| a new edit D     | A, B, D       | none          |

`session.withdraw()` takes the last edit back as if it had never been made. Unlike `undo`, it leaves nothing
to redo, and what could be redone before the edit can be redone again. In the table, withdrawing D leads back
to the row above it. The editor uses this when a new idea is given up. It is only possible directly after the
edit, and listeners receive an `undo` event.

Other code may change the document right after your edit, for example a listener. To be sure that `withdraw` takes back
your edit and no other, pass the revision that the edit returned. If anything has changed since, nothing happens and
the result is `false`:

```ts
const added = session.execute(command);
if (added.ok) session.withdraw({ expectedRevision: added.revision });
```

Loading a document starts a new history. With `load(data, { unsaved: true })` it counts as unsaved,
for example after a crash. Saving is not an edit.

## Events

Listeners get one event for each change: `edit`, `undo`, `redo` or `load`. It contains the new and
previous snapshot, the revision and, except for `load`, the changed nodes.

```ts
session.subscribe((event) => {
  if (event.type === 'load') return showEverything(event.document);
  for (const { nodeId, before, after } of event.changes) {
    if (!before) showAdded(nodeId);
    else if (!after) showRemoved(nodeId);
    else showChanged(nodeId, before, after);
  }
});
```

- The change is complete before any listener runs. A listener that throws cannot revert it or keep
  others from being called; its error goes to the `onListenerError` option. If that function throws, too, both errors
  become one unhandled promise rejection, which shows up in the console.
- A listener may run commands. They apply at once, and their events follow after all listeners have
  received the current event. `event.document` can therefore be older than `session.document`. The
  `revision` in the result of a command is the one that this command made, even if a listener has made later ones.

## Unsaved changes

`hasUnsavedChanges` is false again after undoing back to the saved content. Saving takes two steps,
because writing a file takes time in which the user may continue to edit:

```ts
const save = session.prepareSave();
await writeFile(save.document.toData());
save.confirm(); // edits made during the write still count as unsaved
```

`save.revision` is the revision of that content. Write one after the other; if two writes overlap, nobody knows which of
them ends last.

## Limits

`DEFAULT_LIMITS` bounds the number of nodes (50,000) and the size of titles, notes, labels, IDs, metadata
and history. One idea can have 1,000 references that start there. Pass `limits` to `createSession` to change them. Tree depth has no limit of its own.
