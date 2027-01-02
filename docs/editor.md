# Visual editor

This page is for developers who put the editor into a page of their own. How to work with the finished
application is in the [user guide](user-guide.md).

`Editor` shows a [session](core.md) as an interactive SVG diagram inside any element of a page. It
needs no framework, style sheet or server. The user edits on the diagram, and the diagram also
follows every change made through the session.

```ts
import { createDocument, createSession, Editor } from 'brain-tornado';

const opened = createSession(createDocument('Product ideas'));
if (!opened.ok) throw new Error(opened.error.message);

const container = document.querySelector('#diagram')!; // must have a width and height
const editor = new Editor(container, opened.session, {
  label: 'Product ideas',
  onRejected: (error) => showMessage(error.message), // an edit was refused, for example too long
});

editor.view.select(opened.session.document.rootId);
editor.fitToView();
// When the page no longer needs it:
editor.dispose();
```

[Embedding](embedding.md) describes how to install the package and what the host does.

Several editors can show the same session. Each has its own selection, camera and collapsed
branches in `editor.view`, which are not part of the document or its undo history.

## Actions

Everything the user can do by key is a named action, which a host can also offer in its own buttons
and menus:

```ts
editor.run('add-child'); // false when the action is not available now
editor.canRun('undo'); // for the state of a button; ask again after session and view events
editor.describe('undo'); // "Undo (Ctrl+Z)", for a tooltip
```

A host can turn this into a button in a few lines:

```ts
const button = document.querySelector<HTMLButtonElement>('#undo')!;
button.title = editor.describe('undo');
button.addEventListener('click', () => editor.run('undo'));
const update = () => button.toggleAttribute('disabled', !editor.canRun('undo'));
session.subscribe(update);
editor.view.subscribe(update);
update();
```

The names are in `src/editor/actions.ts`. The application's toolbar works exactly this way.

`editor.show({ nodeId })` selects an idea and brings it into view, also when its branch is collapsed.
`editor.show({ fromId, toId })` does the same with a reference. These are the matches of `findItems` from the core, so the
two make a search, as in `src/ui/find-bar.ts`:

```ts
const [first] = findItems(session.document, readQuery('water'));
if (first) editor.show(first);
```

`editor.shortcuts` lists all actions that have keys, with their names and keys as the user sees them. The
application makes its help from it, so the help cannot be out of date.

## Notes

The editor marks ideas with notes and shows the text while the pointer rests on the mark. Editing notes
is up to the host. With the option `onShowNotes`, a click on the mark and Shift+F2 ask it to do so:

```ts
new Editor(container, session, { onShowNotes: (id) => openMyNotesField(id) });
```

Without the option, the mark is still there and a click on it selects the idea.

![A small window beside the mark shows the notes of Vegetables.](images/notes-preview.png)

## Tags and filter

Tags are words with a `#` in titles and notes, see [the core](core.md#search-and-tags). The editor colors them in titles and shows those
of the notes as labels below the title. With the option `onChooseTag`, the labels can be clicked. What happens then is up to the
host, for example a filter:

```ts
const editor: Editor = new Editor(container, session, { onChooseTag: (tag) => showOnly(tag) });

function showOnly(text: string) {
  const query = readQuery(text);
  editor.view.setFilter((document) => ideasOf(findItems(document, query)));
}
```

`view.setFilter` takes a function that chooses ideas from a document. The editor shows them and everything above them. It calls the
function again after each change of the document. `view.setFilter()` shows everything again, and so does loading a document.
Like the selection, the filter belongs to one editor and is not saved.

Ideas that the user selects, adds or expands stay visible, so nothing disappears while somebody works on it. `view.isFiltered`
tells whether there is a filter, and `view.hiddenCountOf(id)` how many ideas below one are not shown.

![Only the ideas with one tag and the paler ones above them are left.](images/filter.png)

## Collapsed branches

`view.setCollapsed(id, true)` collapses a branch. `view.collapsedIds` has all collapsed branches, and `view.collapseOnly(ids)` collapses
exactly these and expands the others. They are not in the file, so a host that wants to keep them can store them itself:

```ts
const collapsed = [...editor.view.collapsedIds]; // for example, when the page is left
editor.view.collapseOnly(collapsed); // later, with the same document
```

The actions `expand-level`, `collapse-level`, `expand-all`, `collapse-all` and `toggle-all-levels` work on several levels at once.

## Map

With the option `map: true`, a small map of the whole diagram appears in the corner while a part of the
diagram is out of view. A frame shows the visible part. Click or drag on the map to go somewhere else.
`editor.setMapShown(false)` switches it off and `editor.isMapShown` tells its state. The map is left out
when the diagram is smaller than 480 × 320 pixels.

![The diagram is enlarged. The map in the corner shows the whole tree with a frame.](images/map.png)

## SVG export

`editor.exportSvg()` returns `{ text, hiddenCount }`: the content of a file, and the number of ideas
missing in it because their branch is collapsed or the filter hides them. `exportSvg({ includeHidden: true })` includes them. References and tags are in it.
The file shows the whole diagram whatever the zoom, always in light colors, without selection or
controls. It contains no scripts, links or other resources. Titles are shortened as on the screen, and
the full title is the tooltip. Notes are not included. Characters that XML does not allow are replaced.

![An exported file: the community garden as a picture.](images/exported.svg)

`editor.isEditingText` tells whether a title or label is being edited.
Call `editor.commitText()` before saving or exporting. It finishes a title or label that is being edited and
returns false when the title is refused.

## Controls

Keys work only while the diagram itself has the focus, so several editors and other fields on a page
do not disturb each other. On a Mac, Cmd works like Ctrl.

| Key                    | Action                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Tab                    | Add a child to the active idea and type its title                                                                   |
| Enter                  | Add a sibling after the active idea, or a child to the root                                                         |
| F2                     | Rename the active idea, or edit the label of the selected reference                                                 |
| Delete or Backspace    | Delete the selected branches or the selected reference                                                              |
| Ctrl+D                 | Duplicate the selected branches                                                                                     |
| Alt+Up, Alt+Down       | Move the selected siblings up or down                                                                               |
| Alt+Left               | Move the selected siblings out one level, to after their parent                                                     |
| Alt+Right              | Move the selected siblings into the idea above them                                                                 |
| R                      | Refer from the active idea to another one: go there and press Enter. With two selected ideas, connect them          |
| Shift+R                | Select the first reference of the active idea, or the next one of the document                                      |
| A                      | Change the arrows of the selected reference                                                                         |
| Shift+F2               | Show the notes, if the host can                                                                                     |
| +, −, 0                | Zoom in, zoom out, show the whole diagram                                                                           |
| Ctrl+arrow keys        | Pan                                                                                                                 |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut, and paste as children of the active idea                                                                 |
| Ctrl+Z                 | Undo                                                                                                                |
| Ctrl+Shift+Z, Ctrl+Y   | Redo                                                                                                                |
| Arrow keys             | Go to the parent, a child, or the idea above or below; Right also expands. From a reference, go to its start or end |
| Shift+arrow keys       | Go there and add the idea to the selection                                                                          |
| Home                   | Go to the root                                                                                                      |
| Space                  | Collapse or expand the active branch                                                                                |
| Shift+Space            | The same with all levels of the branch                                                                              |
| E, C                   | Show one level more or less of the whole tree                                                                       |
| Shift+E, Shift+C       | Expand all, or show only the root and its branches                                                                  |
| Escape                 | Cancel a drag or a new reference, or clear the selection                                                            |

Tab would normally leave the diagram. **To leave it with the keyboard**, press Shift+Tab, or Escape
and then Tab: without a selection, Tab has its usual meaning. The next arrow key selects the root
again.

| Pointer                                             | Action                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| Click an idea                                       | Select it; with Ctrl or Shift, add it to the selection or remove it     |
| Double-click an idea                                | Rename it                                                               |
| Click a dotted line                                 | Select the reference; hidden ideas at its ends are shown                |
| Double-click a dotted line                          | Edit the label of the reference                                         |
| Drag an idea                                        | Move its branch, or all selected branches                               |
| Click the circle beside an idea                     | Collapse or expand its branch; a number tells how many ideas are hidden |
| Rest on the notes mark                              | Read the notes                                                          |
| Click the notes mark                                | Show the notes, if the host can                                         |
| Click a tag below a title                           | Choose it, if the host uses tags                                        |
| Click or drag on the map                            | Go to that place                                                        |
| Drag the background, or drag with the middle button | Pan                                                                     |
| Wheel or two fingers on a trackpad                  | Pan; with Shift, a wheel pans sideways                                  |
| Ctrl with the wheel, or pinch on a trackpad         | Zoom at the pointer                                                     |

On touch screens:

| Fingers                                 | Action                                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Tap                                     | The same as a click                                                                                   |
| Tap twice                               | The same as a double-click                                                                            |
| One finger                              | Pan, wherever it starts                                                                               |
| Two fingers                             | Pan and zoom                                                                                          |
| Hold an idea for 0.4 seconds, then drag | Move its branch, or all selected branches. Near an edge, the view follows. A second finger cancels it |
| Hold an idea, then release              | Add it to the selection or remove it                                                                  |

The diagram keeps these gestures for itself, so a page around it cannot be scrolled with a finger on the diagram. The targets
for the circle, the notes mark, tags and dotted lines are larger there. Nothing has to be switched on.

The option `keys` replaces all keys. Start from `DEFAULT_KEYS` to change only some:

```ts
const keys = [
  ...DEFAULT_KEYS.filter(({ action }) => action !== 'duplicate'),
  { key: 'j', mod: true, action: 'duplicate' } as const,
];
```

### Editing a title

![A text field with a blue frame lies over the idea Herbs.](images/title-editor.png)

Titles are edited in a normal text field on top of the idea, so text selection, spelling and input
methods work as everywhere. Enter, Tab and leaving the field keep the text, Shift+Enter starts a new
line, and Escape restores the old title. A keyboard on a screen has no Shift+Enter, and its Enter key always finishes the
title. While an input method composes a word, Enter and Escape
belong to it. Adding an idea and typing its title is one undo step, and a new idea that stays without
a title is removed again. A title that the session refuses stays open for correction.

### Moving branches

| Before                                                                          | As a child                                                             | Not allowed                                                                                 |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![A blue bar above the idea Money, joined to the root.](images/drop-before.png) | ![A frame around Money and a bar to its right.](images/drop-child.png) | ![A red frame around Beans, which is inside the dragged branch.](images/drop-forbidden.png) |

The upper edge of an idea means before it, the lower edge after it, and its middle or the space
to its right means as its last child. A bar shows the new place and a frame the new parent. A frame
in the error color means that the branch cannot go there, for example into itself. Releasing there,
releasing far away from every idea, Escape, a lost pointer and any change to the document from
elsewhere leave the document as it is. A move is one undo step, however many branches it takes along.

### References

![A dashed preview leads from Herbs to Small yearly fee.](images/new-reference.png)

R starts a new reference at the active idea. Until the other idea is chosen, everything else still works:
the user can go around, zoom and expand branches. A message in the corner tells what to do, and is announced to
screen readers. Escape, the action `refer` at the same idea, a drag, and any change to the document end it. A new reference has one arrow. If the
two ideas are connected already, their reference is selected instead.

**Labels** are optional. F2 or a double-click on the line opens the same text field as for titles, and an empty text
removes the label. The label sits in the middle of its line, or where it covers the ideas and the other labels
least. It has at most 3 lines; the tooltip has all of it. A line that stands for several references shows none.

A reference and ideas are never selected together: `view.selectedReference` is set, or `view.selectedIds`
has ideas. `view.selectReference(a, b)` selects from code.

## Behavior

- **Selection** can have several ideas. The last one is the active idea, which has a thicker frame. It
  is where keys and new ideas apply. Commands on several ideas treat a branch once, even when ideas
  inside it are selected too.
- **Selected ideas** are never hidden: selecting a hidden idea expands the branches around it, and
  collapsing a branch selects its top node if part of the selection would disappear. After deleting,
  the next sibling, the previous one or the parent is selected.
- **The view follows** the active idea after an action or edit, but not after a click, because a
  second click would then miss.
- **The clipboard** has the branches in an own format for other BrainTornado diagrams and an
  indented outline as text for other programs. Pasted ideas always get new IDs, and pasted data is
  checked like a file. When a browser hands over only the text, as Firefox may do, branches copied in
  the same page are still pasted as branches.
- **Titles** wrap at 260 units and show at most 6 lines, then an ellipsis. The tooltip and the
  accessible name have the full title.
- **Fitting** shows all visible ideas and never enlarges beyond 100 %. A new or newly loaded document
  is fitted automatically, also when the container only becomes visible later. When the container is
  resized, the center stays in the center.
- **Drawing** happens at most once per animation frame, however many changes were made.
- **Colors** follow the `color-scheme` of the page. The CSS variables that start with `--bt-` in
  `src/renderer-svg/style.ts` can be overridden on the `svg` element.
- **Fonts:** the option `fontFamily` sets the font. Titles are measured again when a web font has
  loaded.
- **Accessibility:** the diagram is a tree widget with one tab stop. The active idea is announced
  through `aria-activedescendant`.
- **References** never influence the positions of ideas. They are copied when both ideas are. When an end is hidden, the line goes to the collapsed
  idea, and several lines that would look the same become one. The description of an idea names the ideas that
  it refers to and those that refer to it.

## Limitations

- Checked against the automatic accessibility rules of WCAG 2.2 (A and AA), but not tried with a screen
  reader.
- Pasting plain text from other programs does nothing.
- References have no color or shape that the user can choose. A line can pass behind ideas that are in its way.
- A copy does not keep references that lead to ideas outside it, not even within the same document.
- With a mouse, the view does not scroll by itself when a drag reaches its edge, but the wheel works while dragging.
- Touch is tested with simulated fingers, and was tried on one Android phone, but not on an iPhone or iPad. Notes are not shown while a finger rests on their mark; a tap
  asks the host to show them.
- The style is an inline `<style>` element. A page with a Content Security Policy must allow inline
  styles.
- Tested in the desktop versions of Chromium, Firefox and WebKit that Playwright provides, on Linux.
