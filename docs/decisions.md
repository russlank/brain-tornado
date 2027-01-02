# Design decisions

This page explains why BrainTornado is built the way it is. Each entry has the same three parts:

- **Choice:** what we do
- **Why:** the reason, and what we did not choose
- **Cost:** what we give up

You do not have to read it from start to end. Look up an entry when you wonder "why is it like this?", or
before you change it. If you change a decision, update its entry. New words are explained in
[How it works](how-it-works.md#words-used-in-these-pages).

**Data and undo**

- [Immutable nodes in a table](#immutable-nodes-in-a-table)
- [References belong to the idea where they start](#references-belong-to-the-idea-where-they-start)
- [Branches are copied together](#branches-are-copied-together)
- [Undo by recorded changes](#undo-by-recorded-changes)
- [Events from listeners are queued](#events-from-listeners-are-queued)
- [Sessions never wait](#sessions-never-wait)
- [Changes travel between sessions, not commands](#changes-travel-between-sessions-not-commands)
- [The server is an example, not a part of the product](#the-server-is-an-example-not-a-part-of-the-product)
- [Tags are words in the text](#tags-are-words-in-the-text)
- [Simple checks for regular expressions](#simple-checks-for-regular-expressions)

**Drawing**

- [Tree layout with a band for each branch](#tree-layout-with-a-band-for-each-branch)
- [References do not move ideas](#references-do-not-move-ideas)
- [Redraw everything, touch only what differs](#redraw-everything-touch-only-what-differs)
- [Labels give way to ideas](#labels-give-way-to-ideas)
- [A filter belongs to the view](#a-filter-belongs-to-the-view)
- [Folding by levels](#folding-by-levels)
- [Text measured with a canvas](#text-measured-with-a-canvas)
- [Style inside the SVG](#style-inside-the-svg)
- [A map of a few shapes](#a-map-of-a-few-shapes)
- [A timer beside the animation frame](#a-timer-beside-the-animation-frame)

**Input**

- [Focus on the diagram, not on its nodes](#focus-on-the-diagram-not-on-its-nodes)
- [Keys work only in the focused diagram](#keys-work-only-in-the-focused-diagram)
- [Every control has a key](#every-control-has-a-key)
- [Hold to drag with a finger](#hold-to-drag-with-a-finger)
- [One set of buttons for all screens](#one-set-of-buttons-for-all-screens)
- [A text field above the diagram for titles](#a-text-field-above-the-diagram-for-titles)
- [Adding an idea and naming it is one step](#adding-an-idea-and-naming-it-is-one-step)
- [Typed text wins](#typed-text-wins)

**Files**

- [markdown-it as the Markdown parser](#markdown-it-as-the-markdown-parser)
- [Notes keep their Markdown source](#notes-keep-their-markdown-source)
- [References as links in Markdown](#references-as-links-in-markdown)
- [Export draws from the same scene](#export-draws-from-the-same-scene)
- [Save into the file where the browser can](#save-into-the-file-where-the-browser-can)
- [A file ending of its own](#a-file-ending-of-its-own)
- [Saving by itself never asks](#saving-by-itself-never-asks)
- [The user decides when a new version starts](#the-user-decides-when-a-new-version-starts)
- [Recovery is not saving](#recovery-is-not-saving)

**Project**

- [One package with checked boundaries](#one-package-with-checked-boundaries)
- [The library is compiled, not bundled](#the-library-is-compiled-not-bundled)
- [The application uses no UI framework](#the-application-uses-no-ui-framework)
- [Common tools with exact versions](#common-tools-with-exact-versions)
- [Relative addresses in the build](#relative-addresses-in-the-build)
- [In VS Code, the text counts](#in-vs-code-the-text-counts)
- [Assistants work on the file](#assistants-work-on-the-file)
- [Short conversations with assistants](#short-conversations-with-assistants)
- [Few files at the top](#few-files-at-the-top)
- [A container image that only delivers files](#a-container-image-that-only-delivers-files)

## Data and undo

### Immutable nodes in a table

**Choice:** All ideas are in one table, by ID. Each idea lists the IDs of its children. An idea is never
modified; an edit puts a new version in its place.

**Why:** Any idea can be found directly by its ID. Moving a branch changes only the old and the new
parent. The other obvious form, objects nested inside each other, looks more like the picture, but then
every lookup means searching the tree. Because nothing is modified, any part of the program can keep an
old document without copying it, and nobody can change the document except through a command.

**Cost:** Every edit copies the table and checks the whole tree. That took about 0.2 ms for 1,000 ideas
and 11 to 14 ms for 50,000, measured with Node.js 26 on the development machine. This is fast enough, so
we keep the simple solution.

### References belong to the idea where they start

**Choice:** An idea has a list of the ideas it refers to, each with its arrows. There is at most one reference
between two ideas. Which ideas refer to an idea is calculated, like its parent.

**Why:** Undo, events, the recovery copy and the size limit already work with ideas that change, so references
needed no code there. The other form, a separate table of lines, would be a second kind of thing in each of these
places. One reference for each pair is enough, because its arrows can show both directions, and two lines on top of
each other could not be told apart.

**Cost:** Deleting an idea also changes the ideas that refer to it. A second reference between the same two ideas,
with another meaning, is not possible.

### Branches are copied together

**Choice:** What is copied in one step is one piece of data, with a list of its top ideas. The commands for copies take all
branches at once.

**Why:** Copied ideas get new IDs. Only when all of them are known can a reference be led from one copy to the other. The
alternative was to copy one branch after the other and to add the references in further commands. Every caller would
have to do that, and could forget it.

**Cost:** References from a copy to ideas that were not copied are left out. Keeping them would surprise in another document,
where those ideas do not exist, and in the same one it would double lines that nobody asked for.

### Undo by recorded changes

**Choice:** Every edit records which ideas changed, each before and after. Undo puts the "before" back,
and redo the "after".

**Why:** This one mechanism works for every command. A new command needs no undo code, so nobody can
forget or break it. Redo restores the recorded result instead of running the command again, so new ideas
keep their IDs.

**Cost:** The history keeps old versions of ideas in memory. Unchanged ideas are shared and not copied,
and the length of the history is limited.

### Events from listeners are queued

**Choice:** A listener may run a command while it handles an event. The command takes effect at once, but
its event is sent only after all listeners have received the current one.

**Why:** Refusing such a command could lose what the user typed: when an idea disappears, for example,
its open text field is closed and the text is saved at that moment. Sending the new event immediately
would let some listeners see the second change before the first.

**Cost:** The document in an event can be older than the current document of the session.

### Sessions never wait

**Choice:** All methods of a session work at once, also on a server. Only saving and sending take time, and both happen
outside of the session.

**Why:** Typing must not depend on a connection. And when no other code can run between checking a command and applying it,
no locks are needed. Methods that return promises would be simpler to replace by calls to a server, but then the
editor would have to draw, undo and give up ideas while it waits for answers.

We also did not write a common interface for local and remote sessions. There is only one kind of session; a connection to
a server listens to it and runs commands in it, like any other code.

**Cost:** A page shows an edit before the server has accepted it, so it must be able to take it back.

### Changes travel between sessions, not commands

**Choice:** What an event reports can be repeated in another session with `apply-changes`. Each changed idea must still
be as it was before.

**Why:** Running the same command again would give new ideas other IDs, and undo is no command at all. Changes have neither
problem, and there is one mechanism for both directions. Comparing the ideas finds real conflicts only: edits of
different ideas fit together, although the revision is no longer the same. Merging the changes of one idea would need rules for
each field, and that is worth it only when people really type together.

**Cost:** Two people who add ideas below the same parent at the same moment get a conflict, because the list of children
belongs to the parent. An idea with long notes is sent completely, before and after.

### The server is an example, not a part of the product

**Choice:** `examples/server` runs only on the computer of the developer. It uses the HTTP server of Node.js and the
development server that is here anyway. Edits are normal requests, and changes come back as server-sent events.

**Why:** It should show that the engine is ready for a server and how little is needed, without deciding anything for
people who build a real one: they have their own users, storage and framework. Server-sent events need no package, and a
terminal with `curl` is enough to look at everything. WebSockets would need a package on the server, and their only
advantage, sending in both directions, is not needed: each edit wants an answer, which a request has by nature.

**Cost:** It has no users and no protection except that only the same computer can reach it. Browsers also allow
only six such connections to one address, so not more than five windows of a browser can work at the same time.

### Tags are words in the text

**Choice:** A tag is a word with a `#` in a title or in notes. The file format has no field for tags. They are found when they are needed.

**Why:** Tagging is typing, so it works everywhere a text can be changed: in the diagram, in a file, by an assistant. Undo, the exchange of
changes, Markdown and older versions need nothing new. Many people know it from other programs.

**Cost:** Renaming a tag means changing every text with it. A word such as `#fff` is a tag, even if somebody means a color. The rule for what
counts is strict, so that `C#`, `#12` and web addresses are left alone.

### Simple checks for regular expressions

**Choice:** A few rules refuse regular expressions that could search for years: repeated groups that repeat again, references to groups, and
more than two open repetitions.

**Why:** Nothing can stop an expression that has begun to search, and the page would hang while somebody types. A safe search needs a
library or a thread of its own, which is a lot for a part that few people use.

**Cost:** Some harmless expressions are refused, and somebody who tries can still write a slow one. It slows down only that person's own window, or the
assistant's own server.

## Drawing

### Tree layout with a band for each branch

**Choice:** Every branch gets a horizontal strip of its own, as high as everything in it.

**Why:** Strips do not overlap, so ideas cannot overlap either. An idea also stays in its place when its
own branch grows or is collapsed. Other methods push branches into the gaps of their neighbors. That
saves height, but both advantages are lost.

**Cost:** Diagrams are somewhat higher than necessary.

### References do not move ideas

**Choice:** The tree is arranged first, as if there were no references. Their lines are then drawn between the
finished boxes, behind the ideas.

**Why:** The place of an idea tells where it is in the tree. If a reference could move it, one key press would
rearrange the picture. Lines behind the ideas never cover text.

**Cost:** A long line can pass behind ideas in between. It is dotted and gray, so that the tree stays the main
thing, and it becomes stronger when one of its ideas is selected.

### Labels give way to ideas

**Choice:** A reference has a label only if the user gives it one; adding a reference never asks for it. The label
stands on its line, at the place where it covers the ideas and other labels least, and behind the ideas.

**Why:** Most lines explain themselves, and a question each time would slow down thinking. Free text was chosen
instead of a fixed list of kinds, because every topic needs other words. The title of an idea is more important than
a label, so it is never covered.

**Cost:** In a very full diagram, an idea can hide a part of a label. The bar at the bottom of the application and the
tooltip have all of it. A label can move along its line when ideas around it change.

### Redraw everything, touch only what differs

**Choice:** After every change, all positions are calculated again. The result is compared with what is on
the screen, and only the differences are written.

**Why:** The alternative is to work out in advance what a change affects. That is faster but easy to get
wrong, because one longer title can move the whole diagram. A mistake there leaves parts of an old
picture on the screen.

**Cost:** More calculation for each edit. With 1,000 visible ideas, Chromium and Firefox still show an
edit in the next frame; see the [measurements](performance.md).

### A filter belongs to the view

**Choice:** `ViewState` holds a function that chooses ideas, and `visibleChildrenOf` leaves out the rest. The ideas above a match stay, but
paler. In the application, the filter is part of the search field and ends with it.

**Why:** The layout, the arrow keys, the map and the export already ask `visibleChildrenOf` because of collapsed branches, so they need
nothing new. A match without the ideas above it would not show where it belongs. One field for searching and filtering has one set of rules to learn, and as
it stays open, nobody wonders where the other ideas are.

**Cost:** What the user does must not make an idea disappear, so the view remembers what was selected or expanded since the filter began. Steps among
siblings are switched off while some of them are hidden.

### Folding by levels

**Choice:** E and C show one level more or less of the whole tree, counted from the root. Shift+Space does the same as Space, but with all
levels of a branch. The branches of the root are never hidden this way.

**Why:** In a large tree, one wants to see the main points first and then go deeper. Opening a level leaves the next one closed, so the
picture grows step by step. Ctrl+Space and Alt+Space were not possible, because systems use them for input methods and the menu of
the window.

**Cost:** Single letters are used up as keys. Which branches were open inside a closed one is forgotten when its level is opened.

### Text measured with a canvas

**Choice:** The width of a title is measured with a canvas that is never shown. Measuring and drawing both
use the setting `text-rendering: geometricPrecision`.

**Why:** Measuring in the page itself would make the browser recalculate the page. Without the setting,
Chromium rounds the size of letters at each zoom level, and Arabic text became 3 % wider than measured.

**Cost:** The font must be known before measuring. When a web font arrives late, titles are measured again.

### Style inside the SVG

**Choice:** The styles are part of the SVG element. All class names start with `bt-`.

**Why:** An application that embeds the editor has no style file to include, and the names do not clash
with those of its page.

**Cost:** Pages with a Content Security Policy have to allow inline styles.

### A map of a few shapes

**Choice:** The small map draws all ideas of one color as a single shape, without titles or lines. The
frame around the visible part is an element of its own. The map is hidden while everything is in view.

**Why:** A smaller copy of the diagram would double the number of elements. This way there are seven
shapes however many ideas there are, and panning moves only the frame. The
[measurements](performance.md) show what it costs.

**Cost:** The map shows where something is, but not what it is.

### A timer beside the animation frame

**Choice:** The editor draws in the next animation frame. If the browser has delivered none after 100 ms, it
draws anyway.

**Why:** In automatic tests with WebKit, on about one page in a hundred a frame never came until something
else happened there. A key press then seemed to do nothing. With the timer, this did not happen once on
796 pages.

**Cost:** A page in the background, which gets no frames, draws changes that nobody sees.

## Input

### Focus on the diagram, not on its nodes

**Choice:** Only the SVG as a whole can have the keyboard focus. The attribute `aria-activedescendant`
tells screen readers which idea is active.

**Why:** If a single idea had the focus, redrawing or removing it could lose the focus.

**Cost:** The editor has to draw the mark of the active idea itself.

### Keys work only in the focused diagram

**Choice:** The editor listens for keys on its own diagram, not on the whole page. It uses a key only when
the action is possible at that moment.

**Why:** Listening on the whole page would be simpler, but would take keys away from text fields, other
editors and the application around it. The second rule solves the problem of the Tab key: while an idea is
selected, Tab adds a child. Otherwise it leaves the diagram as usual, so nobody is trapped in it.

**Cost:** The user has to click or tab into the diagram before its keys work. There is one exception to the
second rule: Alt+Left and Alt+Right are used even when a branch cannot move, because the browser would
otherwise leave the page.

### Every control has a key

**Choice:** Keys follow what other programs use, such as Ctrl+F, F3, F1 and F6. Each bar is one stop for the
Tab key, and arrow keys go through its buttons. The help is made from the tables that the keys really come
from.

**Why:** Known keys need no learning. With one stop for each bar, nobody has to press Tab twenty times to
get past it. A help text written by hand would soon be wrong.

**Cost:** The application takes some keys from the browser, for example Ctrl+F. The search of the browser
would not find ideas in collapsed branches.

### Hold to drag with a finger

**Choice:** One finger always moves the view. An idea is dragged only after it was held for a moment. Holding and
releasing adds it to the selection. This is a recognizer of its own, `touch-input.ts`, beside the ones for the mouse. All
of them start the same actions.

**Why:** On a phone, ideas fill most of the screen. If a finger on an idea dragged it at once, every attempt to look around
would change the document. Holding is also how lists on phones work. Fingers need rules that a mouse does not, such as
waiting and a second finger, and mixing both would make each harder to follow.

**Cost:** Nothing on the screen says that holding works, so the help and the user guide must. We count double taps
ourselves, because not all browsers report them. We also look up what lies under the finger ourselves: Chromium reports a tap on
the end of a title as a tap on the small circle beside it, which would collapse the branch.

### One set of buttons for all screens

**Choice:** On a small screen, the same toolbar opens as a menu with names. Only two short bars with the most frequent
actions are added. The size of the window decides, not the kind of device.

**Why:** A separate page for phones would lack every new button until somebody thinks of it. In this way, a new button in the
toolbar is in the menu at once. A narrow window on a computer gets the same layout.

**Cost:** Less frequent actions, such as saving, need two taps. Some actions have two buttons in the page, of which one is
hidden.

### A text field above the diagram for titles

**Choice:** While a title is edited, a normal HTML text field lies exactly over the idea.

**Why:** SVG has no text field. We would have to build the cursor, text selection, clipboard and support
for input methods, such as those for Chinese, ourselves. An HTML text field has all of this.

**Cost:** The field must follow its idea in every redraw. Its text never gets smaller than 85 % of the
normal size, so it is a little larger than the idea when the diagram is zoomed out.

### Adding an idea and naming it is one step

**Choice:** A new idea appears at once, and then its title is typed. For undo, both are one step.

An idea that is given up leaves no trace: what could be redone before can still be redone.

**Why:** The user sees the place of the idea while typing. When the title is finished, the editor withdraws
the empty idea and adds it again with the same ID and the title. Withdrawing is a small addition to the
history: it puts back the undo and redo steps from before the edit. A plain undo is not enough. It would offer
the empty idea for redo, and the steps that could be redone before would be lost.

We did not choose to keep the empty idea out of the document until it has a title. The layout, the drawing and
the selection would then all have to know an idea that does not exist yet.

The empty idea is withdrawn only if it is still the last change. A listener may have answered it with an edit of its
own, and that edit must stay. The editor compares the revision for this, and deletes or renames the idea in an
additional step if it has to.

**Cost:** Listeners of the session see three events for one new idea, and other views of the same session see
the empty idea while its title is typed.

### Typed text wins

**Choice:** If a title or notes change elsewhere while the user is editing them, the text that the user has
typed replaces the other one. Text that was only opened and not changed is never written.

**Why:** The user has just typed it and expects to find it. Refusing it would need a question about two
versions in the middle of typing. Nothing is lost: undo brings the other text back.

**Cost:** A host that changes titles by itself may see its text replaced. It can notice this in the event, which
has the text before and after.

## Files

### markdown-it as the Markdown parser

**Choice:** Markdown is read with the package markdown-it. It is the only package that the application
needs at run time.

**Why:** Markdown has too many special cases to write a parser ourselves. We tried three common packages
with difficult files. Only markdown-it handled every file quickly or refused it at once:

| Package                  | A list with 1,000 levels |
| ------------------------ | ------------------------ |
| markdown-it              | 29 ms                    |
| marked                   | 1.3 s                    |
| mdast-util-from-markdown | more than 12 s           |

The last one also needed more than 12 s for two of ten files that were made to cause trouble.

**Cost:** markdown-it is about two thirds of the application's script. Only `src/formats/markdown` uses it,
so it could be replaced.

### Notes keep their Markdown source

**Choice:** Paragraphs, tables and code from a Markdown file become notes exactly as they are written.
When notes are exported, they become block quotes.

**Why:** Turning them into plain text would lose content. Block quotes are used because any other form
could be mistaken for an idea when the file is read again.

**Cost:** The notes field shows Markdown signs such as `**` instead of bold text.

### References as links in Markdown

**Choice:** References are written as links in a last section "References". Their ideas get a small HTML mark that the
links lead to. The import reads exactly this form, and treats everything else as an ordinary section.

**Why:** Markdown has no sign for a line between two list items. Links are what readers know, and they can be clicked.
A link at the idea itself would mix with its title and could not show an arrow in both directions. The heading marks
that many programs make by themselves exist only for headings, and most ideas are list items.

**Cost:** The titles of these ideas are a little harder to read in the source, and programs that remove HTML
do not jump to them. Another language cannot be used for the heading.

### Export draws from the same scene

**Choice:** The screen and the SVG file use the same code for positions, line breaks and colors:
`scene.ts`, `text-sizer.ts` and `style.ts`. The file then gets newly made elements.

**Why:** Shared code keeps the two pictures alike. Copying the elements from the screen and removing the
buttons and marks would be shorter, but nobody would notice when a removal is forgotten.

**Cost:** The file always has light colors, written directly at each element, because many programs do not
understand CSS variables. Each line of text also states its width, so that it stays in its box if the font
is missing on another computer.

### Save into the file where the browser can

**Choice:** In Chromium browsers, a file that was opened or chosen belongs to the document, and saving writes into
it. In all other browsers, saving downloads a file. Exports are always downloads.

**Why:** With the [File System Access API](https://developer.mozilla.org/docs/Web/API/File_System_API), saving works as
in other programs, and the application knows whether the file was really written. A download does not tell that: if
the browser asks for a place and the user cancels, the application still believes that the document is saved.
Firefox and Safari do not let a page write into files that the user has chosen, so downloads have to stay.

**Cost:** Saving works in two ways, and both have to be tested. The link to the file is lost when the page is
reloaded. Keeping it would mean storing it on the device and asking for permission again.

Four rules protect the files and the work of the user:

- Only a file that was completely written counts as saved. After canceling or an error, the changes stay unsaved, and
  no other document takes their place.
- Before writing, the file is read and compared with what the application last read or wrote. If it differs, another
  program or another page has changed it, and it is not replaced.
- After an error, the document has no file any more. The next save asks for one, so there is always a way to save.
- Saving never writes into an opened Markdown file, because Markdown cannot keep everything.

Three rules make opening safe. A file is read and checked before the application asks about unsaved changes,
so a wrong file never leads to that question. And if the user chooses several files quickly one after the
other, only the last one counts, even if an earlier one takes longer to read.
Finally, the user can go on editing while a file is written. If that happens after the answer "Save", the question comes
again, because the new changes are not in the file.

### A file ending of its own

**Choice:** Documents are saved as `.braintornado`. The content is still JSON. Files with `.json` can be opened, and
saving writes into them as before.

**Why:** An installed application can tell the system which files it opens. With `.json`, it would offer itself for
the files of many other programs.

**Cost:** Other programs do not recognize the ending. To look inside, open the file with a text editor.

### Saving by itself never asks

**Choice:** Auto-save writes only into a file into which the user has already saved since it was opened. It is off
until the user chooses an interval.

**Why:** Browsers show a question before a page writes into a file for the first time. Without a click before it, such a
question is refused or comes as a surprise. Opening a file to read it should also not change it.

Auto-save includes notes that are being typed, but leaves an open title alone, because finishing it would take the
text field away from the user. After an error it stops for this document until the user saves again, so the same message
does not come every minute.

**Cost:** The user has to save once in each document. In browsers that cannot write files there is no auto-save:
a new download every few minutes would only fill the folder.

### The user decides when a new version starts

**Choice:** The files of the application are kept on the device. A newer version is fetched completely in the
background, and a notice offers to load the page again.

**Why:** Starting without a connection needs files on the device. Then the browser alone would not show a new version
until much later, so the application has to look for it. Loading the page by itself could interrupt work.

The application compares the version and commit in `version.json` with its own. Listening only to the browser would not
tell the number, and would miss pages that have no files on the device.

The service worker and the manifest are made by about 200 lines of our own. The usual packages for this bring many
others along, and this application needs only one simple rule: keep the listed files.

**Cost:** A service worker stays in the browser until it is replaced. An installation cannot go back to a version
before 0.4.0 without a [step by each user](deployment.md#new-versions-and-going-back).

### Recovery is not saving

**Choice:** While there are unsaved changes, the browser keeps a copy on the device. After a crash, the
application offers that copy. It is deleted when the document is saved or given up.

**Why:** The user should have only one thing to look after, and that is the file. Restored work
therefore still counts as unsaved.

The copy includes notes that are still being typed, because they can be long. When a new copy does not fit into
the storage, the previous one stays: older work is better than none. The application says so, and the question
after a crash shows the time of the copy.

**Cost:** Recovery works only on HTTPS pages and localhost. The reason is how a copy is recognized as left
behind: every open page holds a [Web Lock](https://www.w3.org/TR/web-locks/), which the browser releases
however the page ends. A copy without a lock belongs to a page that is gone. WebKit sometimes releases a
lock late, so the application looks a second time after one second. Browsers offer these locks only on secure
pages. A time stamp would work everywhere, but could only guess whether a page is gone.

## Project

### One package with checked boundaries

**Choice:** The repository is one npm package with a folder for each part. Tools check which part may use
which other part.

**Why:** Separate packages would need their own versions and builds, without a benefit today. But rules
that nobody checks are soon broken. [Architecture](architecture.md#how-the-rules-are-enforced) lists the
checks.

**Cost:** A new part has to be added to the configuration. In return, moving the core into its own package
later would be easy.

### The library is compiled, not bundled

**Choice:** `npm run build:library` only runs the TypeScript compiler. The result has one file for each
source file.

**Why:** It needs no second build configuration, and the bundler of the other application can leave out
what is not used.

**Cost:** Other applications need a bundler or an import map. There are only two entrances,
`src/index.ts` and `src/headless.ts`. Both have the Markdown format, so markdown-it is always installed along.

### The application uses no UI framework

**Choice:** The bars, panels, menus and dialogs are plain HTML and TypeScript. The icons are drawn for this
program, as short paths in `src/ui/icons.ts`.

**Why:** The editor manages the diagram itself. A framework would only take care of some buttons and panels,
and would be a large dependency for that. An icon package would be another one for some forty small
pictures.

**Cost:** If the application gets many more panels, this should be decided again. The editor would not have
to change.

### Common tools with exact versions

**Choice:** TypeScript in strict mode, Vite, npm, Vitest for tests without a browser and Playwright for
tests in real browsers. All versions are exact.

**Why:** These tools are widely known and need hardly any scripts of our own. Exact versions give everyone
the same result.

**Cost:** Updates have to be made on purpose. TypeScript stays at 6.0 for now, because the current
`typescript-eslint` does not support 6.1 or later.

### Relative addresses in the build

**Choice:** The built page refers to its files with relative addresses.

**Why:** The same build works at the top of a domain and in a subfolder.

**Cost:** None known.

### In VS Code, the text counts

**Choice:** The extension treats a file as text that belongs to VS Code. The diagram shows that text and sends back a new one
after each edit. Undo in the diagram is the undo of VS Code.

**Why:** Saving, automatic saving, recovery, comparing, Git and a text editor beside the diagram then work without any code
here, in the way that users of VS Code know. VS Code also offers extensions to keep a document of their own. Then each of
these would have to be built again, and two undo histories would have to agree.

The extension is packed by `scripts/build-vscode.ts`. The official tool would bring some 200 packages into the project,
for a ZIP archive with two small descriptions.

**Cost:** Each edit writes the whole document as text. The history of VS Code knows texts and not commands, so after undo the
selection stays where it is instead of going back. The Marketplace may ask for something that the official tool knows and this
script does not.

### Assistants work on the file

**Choice:** AI assistants get tools through an MCP server, a program of its own that reads and writes files. It speaks the
protocol with some 200 lines of its own code.

**Why:** A separate program works in VS Code, in Claude Code and elsewhere, and not only where the extension runs. The open diagram
follows the file anyway. The official package for MCP brings a web server and some ninety other packages along, for
things that a program with seven tools does not need. New ideas come as a Markdown list, because assistants write lists well,
and the reader for it was already there.

**Cost:** The assistant does not see edits that are not saved yet. When the protocol changes, this code has to follow.

### Short conversations with assistants

**Choice:** The tools that edit take lists, and do all entries or none. Ids are shortened to what tells them apart, but to no fewer
than five characters. When an answer gets too long, the lowest levels are left out.

**Why:** Everything that goes back and forth takes time and room in the memory of an assistant. Measured with a diagram of 104 ideas,
20 new titles now need one call instead of 20, and half of the characters; reading all titles takes a fifth less. After adding 82
ideas, the answer has 429 characters instead of 5,432. Before, an answer ended after 500 ideas, so an assistant never heard of the later
branches of a large tree. Deleting and disconnecting are tools of their own, so that one can allow changes and still be asked
before something goes away.

**Cost:** The names of some tools changed with 0.9.0, so permissions have to be given again. The description of the tools, which each
conversation loads, grew from 4,463 to 5,427 characters, mostly for references. A short id can become unclear when ideas are added; it is then
refused, and the assistant reads again.

### Few files at the top

**Choice:** The top folder has only what a tool or a reader looks for there. Type settings are in `tsconfig/`,
the settings of Playwright beside the tests that they run, everything about installing in `deploy/`, and
everything that is built in `dist/`.

**Why:** The important files were hard to find among nine files for types and three for Playwright. What is
left has a reason: npm, TypeScript, ESLint and Vite expect their files there, and Vite treats `index.html` as
the start of the application.

**Cost:** Commands for Playwright need the path of their settings; the npm commands have it.

### A container image that only delivers files

**Choice:** The image is nginx with the built files. It has no settings, and runs without root rights and with a
read-only file system. A release is built once in the project's registry and copied to Docker Hub.

**Why:** The application needs no server program, so there is nothing to configure and little to attack.
Copying makes sure that everybody gets the image that was built from the tag.

The one thing that nginx changes is the address of the picture for previews of links. Chats need the full address,
and the files cannot know it, because they work anywhere. The other choice was a fixed address on GitHub, but then
every chat would ask a server that has nothing to do with the installation.

**Cost:** nginx has to be updated, which means a new release even when the application has not changed.
