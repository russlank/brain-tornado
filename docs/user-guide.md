# User guide

This page shows how to work with the BrainTornado application, with pictures of each step. You need no
technical knowledge. To try the application, open
[brain.digixoil.se](https://brain.digixoil.se/). You can also
[run it on your own computer](deployment.md#on-your-own-computer).

On a Mac, use Cmd where this page says Ctrl. On a phone or tablet, start with
[On a phone or tablet](#on-a-phone-or-tablet).

- [Your first tree](#your-first-tree)
- [The window](#the-window)
- [Add and change ideas](#add-and-change-ideas)
- [Select](#select)
- [Move and copy](#move-and-copy)
- [Refer to another idea](#refer-to-another-idea)
- [Hide what you do not need now](#hide-what-you-do-not-need-now)
- [Notes](#notes)
- [Tags](#tags)
- [Find](#find)
- [Show only a part of the tree](#show-only-a-part-of-the-tree)
- [Get around in a large tree](#get-around-in-a-large-tree)
- [Undo](#undo)
- [Files](#files)
- [Save by itself](#save-by-itself)
- [Install it like a program](#install-it-like-a-program)
- [New versions](#new-versions)
- [Unsaved work and recovery](#unsaved-work-and-recovery)
- [Colors](#colors)
- [Document details](#document-details)
- [On a phone or tablet](#on-a-phone-or-tablet)
- [Work with the keyboard only](#work-with-the-keyboard-only)
- [When something is not as expected](#when-something-is-not-as-expected)

## Your first tree

When you open the application, there is one idea, the **root**. It is selected, so you can start at once:

1. Press F2, type `Summer party`, and press Enter. F2 renames the selected idea.
2. Press Tab. This adds a **child**, an idea that belongs to the selected one. Type `Food`:

   ![The idea Summer party, and beside it a text field with the word Food.](images/first-idea.png)

3. Press Enter to finish the title, and Enter again to add a **sibling**, an idea on the same level. Type
   `Music` and press Enter.
4. Press the up arrow key to go back to _Food_, then Tab. Type `Ask who brings what` and press Enter.

   ![Summer party has the children Food and Music. Food has the child Ask who brings what.](images/first-tree.png)

5. Press Ctrl+S. Chrome and Edge ask where to put the file `Summer party.braintornado`. Firefox and Safari download it.

That is most of what you need: **Tab goes deeper, Enter stays on the level, arrow keys go around.** You never
place anything by hand. The program arranges the ideas. Alt+N starts another document.

## The window

The pictures on this page show a sample, the plan of a community garden. To try things on it, press F1 and choose
"Open the sample".

![The window with numbers from 1 to 5 beside its areas.](images/window.png)

1. **Tools** for the document, for undo, and for changing and moving ideas
2. **The diagram.** The blue frame around it means that keys work here
3. **Find, notes, colors and help**
4. **Where you are:** the way from the root to the selected idea. "Unsaved changes" appears before it when
   there is something to save
5. **Size of the document, zoom, map and details**

These are the names of all buttons. A gray button has nothing to do at the moment: there is nothing to undo,
for example, or the root is selected, which cannot be moved.

![The buttons at the top with their names.](images/toolbar.png)

![The buttons at the bottom right with their names.](images/view-bar.png)

Point at a button to see its name and its key. **F1 shows all keys:**

![The help lists all keys in groups.](images/help.png)

The line at the bottom tells which version you use, and has
links to this guide, to the source, and for reporting a problem. The version is often followed by the **commit** in
brackets, which names the exact state of the source. The links open in a new tab, so your document stays open.

## Add and change ideas

| To                                     | Do this                             |
| -------------------------------------- | ----------------------------------- |
| Add a child to the selected idea       | Tab                                 |
| Add a sibling after the selected idea  | Enter                               |
| Rename an idea                         | F2, or double-click it              |
| Finish the title                       | Enter, Tab, or click somewhere else |
| Start a new line in the title          | Shift+Enter                         |
| Keep the old title                     | Escape                              |
| Delete an idea and everything below it | Delete                              |

![A text field lies over the idea Herbs.](images/title-editor.png)

A new idea that you leave without a title disappears again. The root cannot be deleted. With the root
selected, Enter adds a child, because the root has no siblings.

## Select

Most actions apply to what is selected. Click an idea, or go to it with the arrow keys. To select several,
click the others while you hold Ctrl or Shift, or hold Shift with the arrow keys.

![Tomatoes, Pumpkins and Herbs have a blue frame. The one around Herbs is thicker.](images/selection.png)

The idea with the **thicker** frame is the active one. New ideas are added there. Deleting, duplicating,
copying and dragging apply to all selected ideas. Escape clears the selection.

## Move and copy

**With the mouse,** drag an idea. Everything below it comes along. The preview shows where it will land when
you let go:

| On the upper or lower edge: before or after                 | On the middle: as a child                                     | Red: not possible here                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| ![A blue bar above the idea Money.](images/drop-before.png) | ![A blue frame around the idea Money.](images/drop-child.png) | ![A red frame around Beans, inside the branch.](images/drop-forbidden.png) |

An idea cannot be moved into itself, which is what the last picture shows. To stop while you drag, press
Escape.

**With the keyboard,** hold Alt and press an arrow key:

| Keys             | The selected idea moves                   |
| ---------------- | ----------------------------------------- |
| Alt+Up, Alt+Down | up or down among its siblings             |
| Alt+Left         | out one level, to after its parent        |
| Alt+Right        | into the idea above it, as the last child |

**To copy,** press Ctrl+D for a duplicate right after the original. Or press Ctrl+C (Ctrl+X to cut), select
another idea, and press Ctrl+V: the copy becomes a child of that idea. In other programs, such as a mail,
the same copy arrives as an indented list. All of this works with several selected ideas, too.

## Refer to another idea

Some ideas belong together although they are in different branches. A **reference** shows that with a dotted line.
The tree stays as it is: no idea moves.

1. Select the idea where the line should start.
2. Press **R**, or click the button with the two boxes and the dotted line.
3. Click the other idea. Or go there with the arrow keys and press Enter. Escape or the same button cancels.

![A dashed preview leads from Herbs to Small yearly fee. A message says what to do next.](images/new-reference.png)

The new line is selected, so you can change it at once. Press **A**, or click the button with the two arrows, until
the arrows are right. They go around in this order: one way, the other way, both ways, none.

![A thick blue dotted line leads from Herbs to Small yearly fee, with an arrow at its end.](images/reference.png)

**A label** can tell what the line means, for example "needs" or "contradicts". You do not have to give one. With the
line selected, press F2, or double-click the line. Type the text and press Enter. To remove the label, delete the
text.

![The dotted line from Herbs to Small yearly fee has the label "paid from".](images/reference-label.png)

| To                         | Do this                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| Select a reference         | Click its line, or press Shift+R until it is selected                      |
| Go to one of its two ideas | Arrow keys: Left or Up to where it starts, Right or Down to where it leads |
| Change its arrows          | A                                                                          |
| Add or change its label    | F2, or double-click the line                                               |
| Remove it                  | Delete                                                                     |
| Connect two ideas at once  | Select both, then press R. The line starts at the one you selected first   |

- The bar at the bottom names both ideas of the selected reference, and its label.
- There can be one reference between two ideas. For both directions, use the line with two arrows.
- When an end is hidden in a collapsed branch, the line leads to that branch. If several references lead there, they
  share one line without a label. A click on it shows the hidden idea.
- When an idea is deleted, its references go too. Undo brings them back.
- References are copied when both of their ideas are. To copy two connected ideas from different branches, select both
  first. References to ideas that you did not copy are left out.
- A file that contains references cannot be opened with version 0.4.0 or before.

## Hide what you do not need now

Click the small circle beside an idea, or press Space, to collapse its branch. The circle then tells how many
ideas are hidden. The same click or key shows them again. Shift+Space does this with all levels below the idea: an open branch is
folded completely, and a folded one is opened completely.

![The branch What to grow is collapsed. The circle beside it says 6.](images/collapsed.png)

To fold or unfold the whole tree, starting from the root:

| Key     | What you see afterwards                                                           |
| ------- | --------------------------------------------------------------------------------- |
| E       | One level more, everywhere. Press it again for the next level                     |
| C       | One level less                                                                    |
| Shift+E | Everything                                                                        |
| Shift+C | Only the root and its branches. Then open what you need with Space or the circles |

![Only the root and its four branches are left. The circles tell how many ideas are hidden.](images/levels.png)

Two buttons beside the one for collapsing also show a level more or less. On a phone, they are in the menu. While a filter is on, only what it
has found is folded and unfolded.

Nothing is lost: hidden ideas are saved, found and moved along as always. Which branches are collapsed is not
saved in the file, so it opens with everything visible.

## Notes

A title should be short. Everything longer belongs in the notes of an idea. Press Shift+F2, or click the notes
button, and type:

![The field for notes is open beside the diagram, with notes for Vegetables.](images/notes.png)

The notes always belong to the selected idea, so you can leave the field open and go from idea to idea. Press
Shift+F2 again to close it. Escape drops what you have just typed and goes back to the diagram.

Notes can contain [tags](#tags), which also appear below the title.

Ideas with notes have a round mark at the corner. **Point at it to read the notes, click it to edit them:**

![A small window beside the mark shows the notes of Vegetables.](images/notes-preview.png)

## Tags

A tag is a word with a `#` in front of it, such as `#urgent`. Write it anywhere in a title or in the notes. That is all: there is
nothing to set up, and a tag exists as long as somebody uses it. Tags collect ideas that belong together but are in different
branches.

![Tags in the titles of two ideas are colored. Small labels below the titles show the tags of the notes.](images/tags.png)

- A tag in a title has the color of its branch.
- Tags in the notes appear as small labels below the title. **Click one to see only the ideas with this tag.**

A tag begins with a letter. After it, digits, `-`, `_` and dots within the word are fine: `#two-words`, `#v0.8`. So `C#`, `#12` and the end
of a web address are no tags. Capital letters and accents make no difference.

## Find

Press Ctrl+F and type a part of a title, of the notes, or of the label of a reference. Capital letters and accents make no difference.

![The search field with the word plan. The idea Watering plan for the summer is selected.](images/find.png)

Enter goes to the next match and Shift+Enter to the previous one, also into collapsed branches. Escape closes
the field. Afterwards F3 and Shift+F3 go on with the same search.

If the text is in a label, the dotted line is selected. The bar at the bottom names its two ideas, and the arrow keys go to
them:

![The search field with the word needs. The dotted line with this label is selected.](images/find-label.png)

You can be more exact. All parts must be found, in the title and the notes of an idea together:

| Type             | It finds                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `summer plan`    | Ideas with both words, in any order                                                                                           |
| `"summer plan"`  | These words together                                                                                                          |
| `#food`          | Exactly this tag, and not `#foodstamps`. While you type a tag, the field suggests those in use                                |
| `#food #urgent`  | Ideas with both tags                                                                                                          |
| `#food\|#garden` | Ideas with one of the tags, or both. A `-` before it leaves all of them out                                                   |
| `#food -#done`   | Ideas with the first tag and without the second. The `-` also works before a word                                             |
| `/20\d\d/`       | A [regular expression](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions), here any year 20xx |

The button with the sheet, or Alt+O, switches the notes off when you want to search only titles and labels, and on again. The help
(F1) has a short version of this table.

## Show only a part of the tree

Press Ctrl+Shift+L, or click the funnel in the search field. The tree now shows only what is found, and the way there from the
root:

![The search field has the tag #food. Only the ideas with this tag and the paler ones above them are left.](images/filter.png)

Ideas that are paler do not match; they only show where the others belong. The line beside the field tells how many ideas are
shown. **Escape in the field, or its close button, shows everything again.** Your document stays the same: a filter changes only what
you see, and Save always writes all ideas.

You can go on working with what is left:

- Enter goes from the field into the tree, and F3 to the next match. Ctrl+F goes back to the field.
- A new idea stays visible, even if it does not match.
- If a number is on the circle beside an idea, ideas below it are hidden. Click it to see them.
- You cannot move an idea up or down while there are hidden ones beside it, because the new place would be a guess.
- When you delete an idea, hidden ideas below it go, too. A message tells how many.

## Get around in a large tree

| To                  | Mouse or trackpad                                    | Keyboard        |
| ------------------- | ---------------------------------------------------- | --------------- |
| Move the view       | Drag the background, or use the wheel or two fingers | Ctrl+arrow keys |
| Zoom                | Ctrl with the wheel, or pinch on a trackpad          | + and −         |
| See the whole tree  | The button "Fit"                                     | 0               |
| Go back to the root | Click it                                             | Home            |

As soon as a part of the tree is out of view, a small map appears in the corner. The blue frame in it is what
you see now. Click or drag on the map to go somewhere else.

![The diagram is enlarged. The map in the corner shows the whole tree with a frame.](images/map.png)

Alt+M switches the map off and on. It is left out when the window is very small, as on a phone.

## Undo

Ctrl+Z takes back the last change, and Ctrl+Shift+Z or Ctrl+Y brings it back. This works for everything that
changes the content: typing, moving, deleting, pasting and notes. At least the last change can always be
undone, and normally the last 500.

Undo does not cover zooming, selecting, collapsing and filtering. After you open another document, it starts anew.

## Files

| Format                             | What for                                                              | Button |
| ---------------------------------- | --------------------------------------------------------------------- | ------ |
| **BrainTornado** (`.braintornado`) | Your work. Only this format keeps everything                          | Save   |
| **Markdown**                       | An outline as text, for other programs. Can be opened again           | Export |
| **SVG**                            | A picture for documents, slides and web pages. Cannot be opened again | Export |

**Save** (Ctrl+S) works in one of two ways. It depends on what your browser allows:

| Browser                                                           | What Save does                                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Chrome, Edge** and similar, on a page with HTTPS or `localhost` | Asks for a file the first time. After that, Ctrl+S writes into the same file. This also works with a file that you have opened |
| **Firefox, Safari**, and pages without HTTPS                      | Downloads a new file each time, usually into the folder "Downloads". Keep the newest one                                       |

If your browser writes into files:

- It may ask once whether the page may change the file. It asks again after the page was closed or reloaded.
- To save in another place, or under another name, press Ctrl+Shift+S or the button "Save as"
  (the disk with a pencil). From then on, Ctrl+S writes into that file.
- If another program has changed the file meanwhile, it is not replaced. A message tells you, and the next
  Ctrl+S asks for a file.
- After you have opened a Markdown file, Save asks for a new file. Your Markdown file stays as it is.

If your browser downloads: some browsers ask for a place first. If you cancel there, no file is written, but the
application cannot notice that and treats your work as saved. Press Ctrl+S again in that case.

**Open** (Ctrl+O) reads BrainTornado and Markdown files. You can also drag a file from a folder and drop it into the
window:

![A frame around the window says: Drop the file to open it.](images/drop-file.png)

Files that were saved with version 0.3.0 or before end with `.json`. They open as before, and Ctrl+S keeps writing into
them. To give one the new ending, use Ctrl+Shift+S, or simply rename it. The content is the same.

Two samples are in
[examples/documents](../examples/documents).

**Export** (Ctrl+E) opens a menu:

![The menu has the entries Markdown, SVG as shown, and SVG with all ideas.](images/export-menu.png)

"SVG as shown" leaves out what is collapsed or hidden by the [filter](#show-only-a-part-of-the-tree), and tells how many ideas that are. The picture always has light
colors and does not contain notes. References are in it, too. It looks like this:

![An exported picture of the community garden.](images/exported.svg)

A Markdown file can contain things that a tree of ideas cannot, and the other way round. When something was
changed or left out, a message says what:

![A message says that weekend-trip.md was opened with changes, and lists three of them.](images/import-message.png)

[File formats](formats.md) has all details.

## Save by itself

Press Alt+A, or the button with the disk and the clock, and choose how often: from every 30 seconds to every 30 minutes.

![The menu Save automatically, set to every 5 minutes.](images/auto-save.png)

- **Save once yourself first.** Until then there is no file to write into, and "Unsaved changes, save once" is shown
  at the bottom. This also holds for a file that you have just opened, because the browser may ask for permission.
- It does not disturb you. Notes that you are typing are included; a title counts when you have finished it.
- If a file cannot be written, or another program has changed it, a message says so. It then waits until you have
  saved again.
- The browser remembers the choice for all documents. "Off" ends it.

This works in Chrome, Edge and similar browsers, on a page with HTTPS or `localhost`. Other browsers cannot write into
files, so the choice is gray there. Your work is still protected by the [recovery copy](#unsaved-work-and-recovery).

## Install it like a program

You can install the application from its page. It then has its own icon and window, and starts without a connection.
Nothing else changes: it is the same application, and your files stay where they are.

| Browser             | How to install                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------- |
| **Chrome, Edge**    | The install symbol at the right end of the address bar, or "Install" in the browser's menu  |
| **Safari on a Mac** | The menu File, then "Add to Dock"                                                           |
| **Firefox**         | Depends on the version and system. Without installing, it still starts without a connection |

With Chrome or Edge on a computer, the installed application can also open your files: double-click a `.braintornado`
file. The first time, the browser asks whether that is allowed. Each file opens in its own window.

To start without a connection, the page must have been opened once before, with HTTPS or on `localhost`. To remove the
application, use its menu or the list of programs of your system. Your files stay.

## New versions

The application asks its server at every start and once an hour whether there is a newer version. If so, it says:

![Version 9.9.9 is ready. Reload, Later.](images/update.png)

"Reload" starts the new version. If there are unsaved changes, the browser asks before it leaves the page, so you can
save first. "Later" hides the notice; the new version then comes the next time
you open or reload the page.

To ask at once, press F1 and choose "Check for updates". The same place shows which version you have.

## Unsaved work and recovery

If you open or start another document while there are unsaved changes, the application asks first:

![Save the changes to the current document? Save, Discard changes, Cancel.](images/unsaved.png)

You can go on editing while the file is written. If you do, the application asks again, so that these last changes are not
lost either.

While there are unsaved changes, the browser also keeps a copy of your work on your device. After a crash, or
when the page was closed by mistake, open the application again at the same address:

![Community garden has unsaved changes. Restore them? Restore, Discard, Ask again later.](images/recovery.png)

This is a safety net and does not replace saving:

- The copy is removed as soon as you save or discard.
- It exists only in this browser, at this address, and only until you clear the data of the browser. A private
  window forgets it when it is closed.
- It is not encrypted. On a shared computer, save or discard your work before you leave.
- It needs a page with HTTPS, or one on your own computer (`localhost`). For very large documents there may not
  be enough room. A message then tells you, and the last copy that did fit is kept.

## Colors

Alt+T, or the button beside the notes, goes from "as the system" to light, and then to dark. The browser
remembers your choice.

![The application in dark colors.](images/application-dark.png)

## Document details

Alt+I, or the last button at the bottom, shows what the program knows about the document:

![A list with the number of ideas, the last change, the file, the recovery copy and more.](images/details.png)

The useful lines in daily work are "Undo", which says what Ctrl+Z would take back, "File", which says where
Ctrl+S writes, "Auto-save", and "Recovery copy", which says when your unsaved work was last stored, or that this is not possible. If you report a problem, please include "Version".

## On a phone or tablet

Everything from this guide is there, in a layout for small screens:

| The diagram                                                                                             | The menu                                                                         | Moving a branch                                                                            |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ![A phone with five buttons above the diagram and seven below it. Herbs is selected.](images/phone.png) | ![The menu covers the lower part and names every button.](images/phone-menu.png) | ![A frame around What to grow shows where the held idea will land.](images/phone-drag.png) |

- **Below the diagram** are the buttons for the selected idea: add a child, add a sibling, rename, notes, add a
  reference, collapse, delete.
- **Above it** are undo, redo, fit, find and the **menu**, which has everything else with its name: files, moving, zoom,
  colors, help.

A tablet has room for the same bars as a computer. It gets larger buttons, and the gestures are the same.

| To                                    | Do this                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| Select an idea or a dotted line       | Tap it                                                                                      |
| Rename an idea, or edit a label       | Tap it twice                                                                                |
| Move the view                         | Drag with one finger, also when it starts on an idea                                        |
| Zoom                                  | Two fingers                                                                                 |
| Move a branch                         | Hold the idea until it turns pale, then drag. Near the edge of the screen, the view follows |
| Keep it where it was                  | Put a second finger on the screen before you let go                                         |
| Select several ideas                  | Hold each of the others for a moment, then let go                                           |
| Hide or show a branch                 | Tap the circle beside the idea                                                              |
| Show one level more or less           | The menu, "One level more" and "One level less"                                             |
| See only the ideas with a tag         | Tap the tag below a title. The close button of the search shows everything again            |
| Read or edit the notes                | Tap the round mark at the corner of the idea                                                |
| Finish a title                        | The Enter key of the keyboard on the screen, or tap somewhere else                          |
| Move an idea one step, for example up | The menu, under "Move". It stays open, so you can do several steps                          |

Three things are different from a computer:

- Saving downloads a file, and the browser decides where it goes. To go on later, choose "Open" in the menu and look
  for it among the downloads.
- There are no buttons for copy, cut and paste. "Duplicate" is in the menu, and the keys work with a connected keyboard.
- A title cannot get a second line with the keyboard on the screen. Longer text belongs in the notes.

You can also [install it](#install-it-like-a-program), and then it uses the whole screen.

## Work with the keyboard only

Everything can be done without a mouse:

- **F6** goes to the next area: the diagram, the search, the notes, the bar below, the bar above. Shift+F6 goes back.
- **Arrow keys** go from button to button inside a bar, and Enter presses the button.
- **Tab** adds an idea while something is selected in the diagram. To leave the diagram with Tab, press Escape
  first, or use Shift+Tab.

F1 lists all keys. The same list with more explanation is in [Visual editor](editor.md#controls).

## When something is not as expected

| What you see                                     | Why, and what helps                                                                                 |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Keys do nothing                                  | The diagram does not have the focus. Click it, or press F6 until it has the blue frame              |
| Tab leaves the diagram instead of adding an idea | Nothing is selected. Press an arrow key, or click an idea                                           |
| The tree is gone from the view                   | Press 0 to see all of it                                                                            |
| Ideas are missing                                | A number on a circle counts hidden ideas: click it. If the search is open, close it to end a filter |
| An idea does not move up or down                 | A filter hides ideas beside it. Close the search first                                              |
| A title ends with "…"                            | It is longer than six lines. Point at it to read all of it, or put the rest in the notes            |
| The map does not appear                          | The whole tree is visible, the window is small, or the map is switched off (Alt+M)                  |
| A file is not opened                             | The message says why, with the line if possible. The document that was open is still there          |
| Saving makes a new file each time                | The browser cannot write into files, or the page has no HTTPS. See [Files](#files)                  |
| Nothing is saved by itself                       | Save once yourself. See [Save by itself](#save-by-itself)                                           |
| There is no way to install it                    | The page has no HTTPS, the window is private, or it is installed already                            |
| Pasting text from another program does nothing   | Only ideas can be pasted. Save the text as a Markdown file and open that                            |
| No question about unsaved work after a crash     | The address is another one, it has no HTTPS, or the last changes had been saved                     |

More limits are listed in the [README](../README.md#limitations).
