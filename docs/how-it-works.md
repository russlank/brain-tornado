# How it works

This page follows one small document from the data in memory to the picture on the screen and back.
After it you can tell where a change to the picture comes from, and where to look when something is
wrong. It takes about 15 minutes. [Architecture](architecture.md) describes the parts themselves, and
the [developer guide](development.md) how to change them.

- [Words used in these pages](#words-used-in-these-pages)
- [The loop](#the-loop)
- [One document, three forms](#one-document-three-forms)
- [From data to SVG](#from-data-to-svg)
- [Following an edit](#following-an-edit)
- [Following a drag](#following-a-drag)
- [Undo](#undo)
- [One document in two places](#one-document-in-two-places)
- [Changes that are not edits](#changes-that-are-not-edits)
- [Files](#files)
- [Check yourself](#check-yourself)

## Words used in these pages

| Word          | Meaning                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------- |
| **Idea**      | One box in the diagram. The code calls it a _node_                                       |
| **Root**      | The first idea, at the left. Every other idea is somewhere below it                      |
| **Branch**    | An idea together with everything below it                                                |
| **Reference** | A dotted line between two ideas, in addition to the tree                                 |
| **Document**  | All ideas with their titles, notes and order: what is saved in a file                    |
| **Snapshot**  | The document at one moment. It never changes; an edit makes a new one                    |
| **Session**   | An open document. It runs commands, remembers steps for undo and tells others of changes |
| **Command**   | A description of one change, for example "move this branch there"                        |
| **Event**     | The message that something has changed                                                   |
| **Change**    | One idea before and after an edit. An event has a list of them                           |
| **Revision**  | A number that grows with each edit, undo, redo or opened document                        |
| **Action**    | Something the user can do, for example "rename". A key or a button starts it             |
| **Layout**    | The calculated positions of all boxes and lines                                          |
| **View**      | What one user sees of the document: selection, zoom, collapsed branches                  |
| **Camera**    | The part of the view that says how far the diagram is moved and zoomed                   |
| **Codec**     | Code that reads and writes one file format                                               |
| **Host**      | The application or page around the editor                                                |

## The loop

The diagram is not a drawing that the user changes. It is the **result of a calculation** from the
document. The user's input never touches the SVG; it becomes a command that changes the document, and
the picture follows.

```mermaid
flowchart LR
    Input[Key, pointer, button] -->|action| Command[Command]
    Command -->|checked and applied| Document[(Document)]
    Document -->|event| Frame[Next frame]
    Frame -->|layout and comparison| SVG[SVG on the screen]
    SVG -.->|the user sees it and acts| Input
```

The arrows go one way only. That has practical consequences:

- The picture catches up with the data in the next frame, whatever the change was.
- Undo, opening a file and an edit from another program need no drawing code of their own. They change
  the document, and the same loop shows it.
- Everything up to the document runs and is tested without a browser.

## One document, three forms

The example has four ideas: _Garden_ contains _Herbs_ and _Flowers_, and _Herbs_ contains _Mint_, which
has notes.

**In a file**, it is JSON (here without the fields around `nodes`):

```json
{
  "g": { "id": "g", "title": "Garden", "children": ["h", "f"] },
  "h": { "id": "h", "title": "Herbs", "children": ["m"] },
  "m": { "id": "m", "title": "Mint", "notes": "Likes shade", "children": [] },
  "f": { "id": "f", "title": "Flowers", "children": [] }
}
```

**In memory**, it is a table of nodes by ID. A node knows its children but not its parent. A second
table, calculated from the first, answers who the parent is:

```mermaid
flowchart LR
    subgraph Nodes["Nodes by ID: the document"]
        g["g: Garden<br/>children: h, f"]
        h["h: Herbs<br/>children: m"]
        m["m: Mint<br/>notes: Likes shade<br/>children: none"]
        f["f: Flowers<br/>children: none"]
    end
    subgraph Parents["Parents: calculated"]
        ph["h → g"]
        pf["f → g"]
        pm["m → h"]
    end
    Nodes --> Parents
```

**On the screen**, it is a flat list of SVG groups, one for each visible idea. The groups are not nested in each other. You see the hierarchy in the positions and lines, and screen
readers get it from attributes. This is
the group of _Mint_, as Chromium has it:

```html
<g
  id="bt-1-3"
  role="treeitem"
  aria-selected="false"
  data-node-id="m"
  class="bt-node bt-branch-0"
  transform="translate(249 -43)"
  aria-label="Mint"
  aria-level="3"
  aria-posinset="1"
  aria-setsize="1"
  aria-description="Has notes"
>
  <title>Mint</title>
  <rect class="bt-box" rx="10" width="55" height="36"></rect>
  <text class="bt-text"><tspan x="27.5" y="22.9">Mint</tspan></text>
  <g class="bt-notes" aria-hidden="true" transform="translate(47 0)">
    <circle class="bt-target" r="8"></circle>
    <circle r="8"></circle>
    <path d="M-3.5 -3h7M-3.5 0h7M-3.5 3h4"></path>
  </g>
</g>
```

Every value in it has a source:

| In the SVG                                 | Comes from                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| `data-node-id="m"`                         | The ID in the document. It links the element to the data                            |
| `transform="translate(249 -43)"`           | The layout: the position of the box                                                 |
| `width="55"`                               | The measured width of the title plus padding                                        |
| `<tspan>`, one for each line               | The title, broken into lines                                                        |
| `<g class="bt-notes">`, `aria-description` | There are notes; the description also names ideas that are connected by a reference |
| `class="bt-target"`                        | Nothing in the document. It is invisible, and larger on touch screens, for fingers  |
| `class="bt-branch-0"`                      | The first branch below the root, which gives _Herbs_ and _Mint_ one color           |
| `aria-level`, `-posinset` and `-setsize`   | The place in the hierarchy                                                          |
| `aria-selected`                            | The view, not the document                                                          |

Lines between ideas are `<path>` elements with `data-edge-to="m"`. The line is named after the idea at its right end, because only one line leads to each idea.

A reference is stored at the idea where it starts, as in `"references": [{ "toId": "f", "arrows": "end" }]`. In memory,
a third table answers which ideas refer to an idea. It is calculated too.

## From data to SVG

Four steps lead from the document to the elements. The first three only calculate:

```mermaid
flowchart TD
    Doc[(Document)] --> Visible["1. Visible tree<br/>without collapsed branches<br/>and what a filter hides"]
    ViewState[(View state)] --> Visible
    Visible --> Measure["2. Measure<br/>break titles into lines, place tags, get box sizes"]
    Measure --> Layout["3. Layout<br/>box of every idea, line of every edge"]
    Layout --> Compare["4. Compare<br/>write only what differs"]
    Compare --> Elements[SVG elements]
    Camera[Camera] -->|one transform for everything| Elements
```

`createScene` in `src/renderer-svg/scene.ts` does the first three. It gives the layout two functions: one
tells the visible children of an idea, the other the size of its box. The layout knows nothing about SVG or
fonts, so its tests can simply use made-up sizes.

<!-- source: src/renderer-svg/scene.ts -->

```ts
const layout = layoutTree({
  rootId: document.rootId,
  childrenOf: (id) => source.visibleChildrenOf(id),
  sizeOf: (id) => cards.cardOf(document.get(id) as IdeaNode).size,
});
const references = visibleReferencesOf(source, layout, labels);
```

The dotted lines of references come last. They are drawn between the finished boxes and never move an
idea, so adding one leaves everything where it was.

**Measuring** uses a canvas that is never shown. An idea is measured again only when
it has changed or a font has loaded.

**The layout** gives every branch a horizontal band of its own, as high as everything inside it. Bands
never overlap, so neither can ideas:

![Seven ideas on three levels. The band of Herbs is as high as its three children, and Herbs is in its middle.](images/layout-bands.svg)

This takes two passes. The first goes from the outermost ideas back to the root and adds up the heights.
The second goes from the root outwards and gives every idea its position.

**Comparing** keeps this fast. All positions are calculated for each change, but only few elements really
change, and only those are written. The renderer keeps one
element for each ID. An element is created when an ID appears, removed when it is gone, and otherwise
updated. Writing an attribute that has not changed is skipped:

<!-- source: src/renderer-svg/svg.ts -->

```ts
export function setAttributes(element: SVGElement, attributes: Attributes): void {
  for (const [name, value] of Object.entries(attributes)) {
    const text = String(value);
    if (element.getAttribute(name) !== text) element.setAttribute(name, text);
  }
}
```

So the program never has to predict what a change does to the picture. It simply compares.

### World and screen

The layout uses its own coordinates, called **world**: the left center of the root is at 0, 0. The
**camera** says how the world is shown. It is one `transform` on the group around everything:

```html
<g class="bt-viewport" transform="translate(248 200) scale(1)"></g>
```

`screen = world × scale + offset`. _Mint_ is at 249, −43 in the world, so it is drawn at 249 × 1 + 248 =
497 and −43 × 1 + 200 = 157 on the screen. For the pointer the calculation goes backwards:

<!-- source: src/view/camera.ts -->

```ts
export function toWorld(camera: Camera, screen: Point): Point {
  return { x: (screen.x - camera.x) / camera.scale, y: (screen.y - camera.y) / camera.scale };
}
```

Panning and zooming change only the camera, so they write one attribute, however large the diagram is.

## Following an edit

The user selects _Mint_, presses F2, types "Peppermint" and presses Enter.

```mermaid
sequenceDiagram
    actor User
    participant Keys as Keyboard input
    participant Editor
    participant Field as Title editor
    participant Session
    participant Diagram as SVG diagram

    User->>Keys: F2
    Keys->>Editor: run("rename")
    Editor->>Field: open over the idea
    User->>Field: "Peppermint", Enter
    Field->>Editor: commit
    Editor->>Session: execute(update-node)
    Session->>Session: check, apply, remember for undo
    Session-->>Editor: event "edit"
    Editor->>Editor: request one frame
    Note over Editor,Diagram: next animation frame
    Editor->>Diagram: render(view)
    Diagram->>User: new width, new text
```

**1. The key becomes an action.** Keys, toolbar buttons and host applications all start the same named
actions, so there is one implementation of "rename".

**2. The title is edited in a normal text field** above the SVG. This is where input methods, selection
and spelling come from.

![A text field with a blue frame lies over the idea Herbs.](images/title-editor.png)

**3. The action runs a command.** A command is plain data that says what should happen:

```ts
session.execute(
  { type: 'update-node', nodeId: 'm', changes: { title: 'Peppermint' } },
  { label: 'Rename' },
);
```

**4. The core works on a draft.** The current document is never touched. When a check fails, the draft
is dropped and nothing has happened. Otherwise the draft yields a list of changed nodes, each before and
after:

<!-- source: src/core/commands/changes.ts -->

```ts
export interface NodeChange {
  readonly nodeId: NodeId;
  readonly before: IdeaNode | undefined;
  readonly after: IdeaNode | undefined;
}
```

**5. Listeners get one event** with that list. For this edit it contains (documents left out):

```json
{
  "type": "edit",
  "label": "Rename",
  "revision": 1,
  "previousRevision": 0,
  "transactionId": 1,
  "changes": [
    {
      "nodeId": "m",
      "before": { "id": "m", "title": "Mint", "notes": "Likes shade", "children": [] },
      "after": { "id": "m", "title": "Peppermint", "notes": "Likes shade", "children": [] }
    }
  ]
}
```

**6. The editor asks for one frame.** Ten commands in a row still lead to one redraw. This is all of it:

<!-- source: src/editor/editor.ts -->

```ts
#draw(): void {
  if (this.#layoutIsStale) {
    this.#layoutIsStale = false;
    this.#diagram.render(this.view);
    if (this.#diagram.scene) this.#map?.setScene(this.#diagram.scene);
  }
  this.#adjustCamera();
  this.#diagram.setSelection(this.view.selectedIds, this.view.selectedReference);
  this.#newReference.draw();
  this.#diagram.setCamera(this.view.camera);
  this.#map?.update(this.view.camera, this.#size);
  this.#placeTextEditor();
}
```

**7. The renderer compares.** For this edit the browser recorded changes of the tooltip, the label, the
width of the box, the text and the position of the notes mark, all in the group of _Mint_. The boxes of
the other ideas were left alone. Only selection marks and the small collapse signs are written each time.

## Following a drag

Now the user drags _Mint_ onto _Flowers_. The SVG is asked only one thing, as for every click: **which
idea** is under the pointer. Everything after that is calculated from the layout.

```mermaid
sequenceDiagram
    actor User
    participant Drag as Branch drag
    participant Move as Branch move
    participant Layout
    participant Diagram as SVG diagram
    participant Session

    User->>Drag: press on an idea
    Drag->>Diagram: hitTest: which idea?
    User->>Drag: move more than 5 pixels
    Drag->>Move: start(idea)
    loop every pointer move
        Drag->>Move: move(point on the screen)
        Move->>Move: toWorld(camera, point)
        Move->>Layout: findDropPlace
        Layout-->>Move: idea, and before / after / child
        Move->>Move: build the command, or none
        Move->>Diagram: showDrag(preview)
    end
    alt release at a valid place
        Drag->>Move: drop
        Move->>Session: execute(move-branches)
    else Escape, lost pointer, or a change from elsewhere
        Drag->>Move: cancel
        Note over Session: nothing has happened
    end
```

| Upper edge: before                                                              | Middle: as a child                                                     | Not allowed                                                                                 |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![A blue bar above the idea Money, joined to the root.](images/drop-before.png) | ![A frame around Money and a bar to its right.](images/drop-child.png) | ![A red frame around Beans, which is inside the dragged branch.](images/drop-forbidden.png) |

With a finger, `touch-input.ts` takes the place of the branch drag: it waits until the idea is held, because a finger that
moves at once moves the view. From `start(idea)` on, everything is the same.

The preview and the later command come from the same object, so the branch always lands where the
preview showed it:

<!-- source: src/editor/branch-move.ts -->

```ts
move(point: Point): void {
  const { document, camera } = this.#view;
  const { layout } = this.#diagram;
  const place = layout && findDropPlace(layout, document.rootId, toWorld(camera, point));
  this.#command = place && moveTo(document, this.#draggedIds, place);
  const preview: DragPreview = {
    draggedIds: this.#draggedIds,
    place,
    parentId: this.#command?.parentId,
  };
  this.#diagram.showDrag(preview);
}
```

Look at what changes in the document. _Mint_ itself is not in the list:

| Node        | Before            | After             |
| ----------- | ----------------- | ----------------- |
| `h` Herbs   | `children: ["m"]` | `children: []`    |
| `f` Flowers | `children: []`    | `children: ["m"]` |

The hierarchy exists only in the child lists, so moving a branch changes two nodes, whether it contains
one idea or a thousand. On the screen, the group of _Mint_ is still **the same element**, with another
position and color. Because elements survive, a redraw loses neither the keyboard focus nor a running
gesture.

## Undo

Undo needs no knowledge of what a command did. It swaps before and after in the list of changes and
applies it like any other change:

<!-- source: src/core/commands/changes.ts -->

```ts
export function reverseChanges(changes: readonly NodeChange[]): readonly NodeChange[] {
  return Object.freeze(
    changes.map(({ nodeId, before, after }) =>
      Object.freeze({ nodeId, before: after, after: before }),
    ),
  );
}
```

```mermaid
flowchart LR
    A["Document A<br/>Mint in Herbs"] -->|"changes: before → after"| B["Document B<br/>Mint in Flowers"]
    B -->|"the same changes, reversed"| A
```

The two documents share all nodes that are equal, so the history costs little. After an undo the loop
runs as always: event, frame, layout, comparison. _Mint_ moves back in the picture without a line of
drawing code for undo.

## One document in two places

The list of changes can do one thing more. It is plain data, so it can travel: to another window, or to a server. There,
the command `apply-changes` repeats it in another session, and the loop draws the result as always.

```mermaid
flowchart LR
    subgraph One[Session 1]
        E1[Edit, undo or redo] --> Ev[Event with changes]
    end
    subgraph Two[Session 2]
        Check{Is each idea still<br/>as it was before?}
        Check -->|yes| Apply[The same change,<br/>with the same IDs]
        Check -->|no| Conflict[revision-conflict:<br/>nothing changes]
    end
    Ev -->|apply-changes| Check
```

The field `before` is what makes undo possible, and here it protects the work of others. If somebody has renamed _Mint_ in
session 2 in the meantime, the change does not fit and is refused. If they have renamed _Flowers_, it fits.

The application does not use this; it has one session and no server. [Documents on a server](server.md) shows how to build
on it, and [an example](../examples/server/README.md) lets you try it with two windows.

## Changes that are not edits

Selection, zoom, collapsed branches and filter belong to the **view state** of one editor. They are neither saved
nor undone, and two editors on one document can differ in them.

| The user           | Changes                            | Work in the next frame                             |
| ------------------ | ---------------------------------- | -------------------------------------------------- |
| pans or zooms      | Camera                             | One `transform`                                    |
| selects            | Selection                          | Marks on the ideas involved                        |
| collapses a branch | Set of collapsed IDs               | A new layout; elements of hidden ideas are removed |
| filters            | The IDs that the filter has chosen | The same                                           |
| edits              | Document                           | A new layout                                       |

![The branch What to grow is collapsed. A circle beside it shows that 6 ideas are hidden.](images/collapsed.png)

A collapsed branch is still complete in the document. The layout is just told that it has no children.
Showing one level more or less is the same change for several branches at once.

## Files

A file is another form of the document, so saving and opening do not involve the picture. Whatever comes
in is treated as untrusted and is checked completely before it replaces anything:

```mermaid
flowchart LR
    File[JSON or Markdown] --> Codec[Codec: read the format]
    Codec --> Check{All rules of<br/>a document met?}
    Check -->|no| Message[Message with reasons;<br/>the open document stays]
    Check -->|yes| Ask{Unsaved<br/>changes?}
    Ask -->|cancel| Stay[The open document stays]
    Ask -->|none, saved or given up| Load[session.load]
    Load --> Loop[The same loop as for an edit]
```

The SVG export is the one format that is made from the picture's side. It uses the same `createScene`, so
line breaks and positions are those of the screen, but draws new elements without any controls.

## Check yourself

Try to answer before you open the answers.

1. A title becomes so long that its box gets a second line. Which ideas may move, and who decides that?
2. A host application changes a title with `session.execute` while the user has the diagram open. What
   does the host have to do so that the diagram shows it?
3. You find a `<g data-node-id="x">` in the wrong place. Would you look in the document, the layout or
   the renderer first?
4. Two sessions have the same document. One adds an idea below _Herbs_, and the other one renames _Herbs_ at the same
   moment. Does the change of the first fit in the second?

<details>
<summary>Answers</summary>

1. Those in the other branches above and below, because the band becomes higher, and the ideas inside
   its own branch if the box also becomes wider. Nobody decides it in advance. The layout is calculated anew, and the comparison finds
   the elements with another position.
2. Nothing. The editor is subscribed to the session and draws the next frame.
3. Start with the layout: `transform` is copied from it. If the idea has the wrong _parent_, look at
   `children` in the document. The renderer decides nothing about positions.
4. No. A new idea also changes its parent, because the parent has the list of children. _Herbs_ is then no longer as it was
   before, and the answer is `revision-conflict`.

</details>

**Next:** [Architecture](architecture.md) for the parts and their rules, or the
[developer guide](development.md) to change something yourself.
