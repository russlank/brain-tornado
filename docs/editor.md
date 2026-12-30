# Visual editor

`Editor` shows a [session](core.md) as an interactive SVG diagram inside any element of a page. It
needs no framework, style sheet or server. Editing on the diagram itself is not implemented yet;
the diagram follows every change made through the session.

```ts
import { createDocument, createSession } from './core/index.ts';
import { Editor } from './editor/index.ts';

const opened = createSession(createDocument('Product ideas'));
if (!opened.ok) throw new Error(opened.error.message);

const container = document.querySelector('#diagram')!; // must have a width and height
const editor = new Editor(container, opened.session, { label: 'Product ideas' });

editor.view.select(opened.session.document.rootId);
editor.fitToView();
// When the page no longer needs it:
editor.dispose();
```

Several editors can show the same session. Each has its own selection, camera and collapsed
branches in `editor.view`, which are not part of the document or its undo history.

## Controls

| Input                                               | Action                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| Drag the background, or drag with the middle button | Pan                                                                     |
| Wheel or two fingers on a trackpad                  | Pan; with Shift, a wheel pans sideways                                  |
| Ctrl or Cmd with the wheel, or pinch on a trackpad  | Zoom at the pointer                                                     |
| Click a node                                        | Select it                                                               |
| Click the circle beside a node                      | Collapse or expand its branch; a number tells how many ideas are hidden |

## Behavior

- **Selection** is always visible: selecting a hidden idea expands the branches around it, and
  collapsing a branch selects its top node if the selection would disappear. When the selected idea
  is deleted, its closest remaining ancestor is selected.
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

## Limitations

- Keyboard navigation and editing on the diagram are not implemented yet.
- On touch screens, one finger pans; there is no pinch zoom, but the zoom buttons of the
  application work.
- The style is an inline `<style>` element. A page with a Content Security Policy must allow inline
  styles.
- Tested in Chromium only.
