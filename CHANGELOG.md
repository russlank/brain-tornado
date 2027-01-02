# Changelog

What changed in each version, for people who use or embed BrainTornado. Versions follow
[Semantic Versioning](https://semver.org/). Before 1.0.0, a new second number can change the API.

## [0.9.0] - 2027-01-02

- Tags: write a word such as `#urgent` in a title or in notes. Tags stand out in titles, and those in notes appear below the title. A
  click on one shows only the ideas with it. See [Tags](docs/user-guide.md#tags).
- Ctrl+Shift+L shows only the part of the tree that matches a search, with the way there from the root. See
  [Show only a part of the tree](docs/user-guide.md#show-only-a-part-of-the-tree).
- The search understands `#tags`, `#one|#other` for either tag, several words, `"words together"`, `-without` and `/regular expressions/`. A button, or Alt+O, leaves the notes out. The help shows examples.
  Several words no longer have to stand together, unless they are in quotes.
- E and C show one level more or less of the whole tree, Shift+E and Shift+C all or only the main branches. Shift+Space
  folds or unfolds all levels of one branch. See
  [Hide what you do not need now](docs/user-guide.md#hide-what-you-do-not-need-now).
- All of this also works in VS Code. AI assistants can search and read with the same rules, so they need to read less.
- AI assistants can connect ideas with references, add to notes, and change, move or delete many ideas in one step. If one change
  does not fit, nothing is changed. Of a large tree, they now see the upper levels of all branches. See
  [Work with an AI assistant](docs/assistants.md). Your assistant may ask for permission again, because `change_idea`, `move_idea` and
  `delete_idea` became `change_ideas` and `delete_ideas`.

### For developers

- `findText` became `findItems`, which takes a query from `readQuery`. New are `ideasOf`, `tagsOf` and `tagsInUse`. See
  [Search and tags](docs/core.md#search-and-tags).
- `view.setFilter` shows a part of the document, and the option `onChooseTag` makes the tags below titles clickable. See
  [Tags and filter](docs/editor.md#tags-and-filter).
- `view.collapsedIds` and `view.collapseOnly` read and set all collapsed branches at once. See
  [Collapsed branches](docs/editor.md#collapsed-branches). New is also the option `onMessage`.
- The option `includeCollapsed` of `exportSvg` is now `includeHidden`.

## [0.8.1] - 2027-01-02

- The extension for VS Code can now find with Ctrl+F, export as Markdown or SVG with Ctrl+E, and show all keys with `?`. A
  line at the bottom shows the path to the selected idea. Alt+M hides the small map, for all diagrams.
- The extension is on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=russlank.brain-tornado), so VS Code can
  install it and keep it up to date.

## [0.8.0] - 2027-01-02

- An extension for VS Code shows `.braintornado` files as diagrams, and **New File…** there offers a new one. Saving, undo and recovery are those of VS Code. See
  [BrainTornado in VS Code](docs/vscode.md).
- AI assistants can read and edit `.braintornado` files through an MCP server. It is part of the extension, and a file of its own
  for other programs. See [Work with an AI assistant](docs/assistants.md).

### For developers

- `editor.isEditingText` tells whether a title or label is being edited.
- The release has two more files: `brain-tornado-vscode-0.8.0.vsix` and `brain-tornado-mcp-0.8.0.mjs`.

## [0.7.1] - 2027-01-02

- BrainTornado works on phones and tablets. Small screens get large buttons above and below the diagram, and a menu with
  the names of all others. One finger moves the view, two zoom, holding an idea lets you drag or select it, and two taps
  rename it. See [On a phone or tablet](docs/user-guide.md#on-a-phone-or-tablet).
- While a new reference waits for its other idea, the same button or key cancels it.

### For developers

- The editor understands fingers without any setting. A finger on an idea no longer drags it at once. See
  [Controls](docs/editor.md#controls).

## [0.7.0] - 2027-01-01

Nothing changes for users of the application. This version is for developers.

### For developers

The document engine is prepared for documents on a server. The new page [Documents on a server](docs/server.md) explains how.
Code for 0.6.1 works without changes.

- `npm run dev:server` starts a small server for trying this out, on your own computer only. It is an example, and not part
  of the application, the container image or the package. [Its page](examples/server/README.md) has a tour and describes its
  interface.
- The [examples](examples/README.md) have an overview, and the document engine a [list of its errors](docs/core.md#errors).
- `brain-tornado/headless` has the engine and the file formats without the editor. TypeScript then needs no types of a
  browser.
- The command `apply-changes` repeats the changes of an event in another session, and refuses them when one of the ideas
  has changed in the meantime.
- `undo`, `redo` and `load` also accept `expectedRevision`.
- `createSession(data, { revision })` goes on counting after a restart, and `prepareSave()` tells its `revision`.

## [0.6.1] - 2027-01-01

- Ctrl+F also finds the labels of references, and selects the dotted line. See [Find](docs/user-guide.md#find).
- Ideas that are copied, cut or duplicated together keep the references between them, also when they come from different
  branches.

### For developers

This version changes the API, although only the third number is new. Please read this before you update the library.

- `insert-branches` and `duplicate-branches` replace `insert-branch` and `duplicate-branch`. They take several branches and
  copy the references between them.
- `document.branchesData(ids)` replaces `branchData(id)`, and returns `{ rootIds, nodes }`.
- `findText` replaces `findNodes`. A match is `{ nodeId }` or `{ fromId, toId }`, and `editor.show` takes either of them
  instead of an ID.

## [0.6.0] - 2027-01-01

This version closes gaps in which work could be lost. Updating is recommended.

- Editing could go on after the answer "Save" to the question about unsaved changes, while the file was still written.
  These last changes were lost when the other document opened. Now the question comes again.
- Of several files that the device opens with the application, the last one is shown, even if an earlier one takes
  longer to read.
- A second Ctrl+S no longer asks for a file for another document that was opened in the meantime.

### For developers

- Giving up a new idea could take back an edit that a listener had made in answer to it. Now that edit stays.
  `session.withdraw({ expectedRevision })` does the same for your code.
- `execute` and `load` return the revision of their own change, even if a listener has made later ones.
- An error thrown by `onListenerError` no longer keeps other listeners from being called.
- `view.setCamera` copies the camera, and throws a `RangeError` for values with which nothing could be shown. The camera
  and the selection that `view` returns are frozen.
- `Publisher`, `preorder` and `sameReference` are no longer exported. They were helpers and not documented.

## [0.5.0] - 2026-12-31

- An idea can refer to any other idea, whatever branch it is in. A dotted line shows it, with an arrow at one end, at
  both or at none, and with a label if you like. Press R, or use the new buttons. See [Refer to another idea](docs/user-guide.md#refer-to-another-idea).
- References are saved in the document, are in the exported picture, and become links in Markdown, from where they can
  be opened again.

### For developers

- New commands `set-reference` and `remove-reference`. An idea has a list of `references`, and a document lists all of
  them with `document.references()`. See [Document engine](docs/core.md#documents).
- `editor.view.selectedReference` tells which reference is selected, and `selectReference` selects one.
- `document.readingOrder()` gives all IDs from top to bottom, and `displayTitle` a text for an idea without a title.
- `editor.commitTitle()` is now `editor.commitText()`, because it also finishes a label.

### For installations

- Version 0.4.0 and older ones refuse a document that contains references, instead of losing them. Documents without
  references still open there. See [New versions, and going back](docs/deployment.md#new-versions-and-going-back).

## [0.4.0] - 2026-12-31

- The application can be installed like a program, and starts without a connection. See
  [Install it like a program](docs/user-guide.md#install-it-like-a-program).
- Documents are saved with the ending `.braintornado`. An installed application can open them with a double-click. Files
  with `.json` still open, and saving still writes into them.
- A notice tells when there is a newer version. "Check for updates" in the help asks at once.
- A file can be opened by dropping it into the window.
- Alt+A switches auto-save on, every 30 seconds to 30 minutes. It works in browsers that can write into files, after the
  document was saved once.
- "Save as" (Ctrl+Shift+S) has a button of its own beside Save. Before, it was in the export menu.

### For installations

- Going back to a version before 0.4.0 needs a step by each user. See
  [New versions, and going back](docs/deployment.md#new-versions-and-going-back).

## [0.3.0] - 2026-12-31

- In Chrome, Edge and similar browsers, saving writes into the file that was opened or chosen, instead of downloading
  a new one each time. Canceling keeps the changes unsaved. A file that another program has changed is not replaced.
- Ctrl+Shift+S, or "Another JSON file" in the export menu, saves as another file.
- The document details show the file.

## [0.2.2] - 2026-12-30

### Fixed

- Giving up a new idea, with Escape or without a title, no longer leaves an empty idea for redo, and what could be
  redone before can still be redone.
- When a document becomes too large for the recovery copy, the last copy that did fit is kept. Before, it was
  deleted.
- The question about unsaved work also comes when the application is opened again directly after its page was
  closed. In WebKit, it was sometimes missing until the next start.
- The recovery copy includes notes that are still being typed.
- Notes that are refused because they are too long stay with their idea until they are corrected. Before, they
  were lost when another idea was selected.
- Opening the field of a title without changing it no longer replaces a title that was changed elsewhere meanwhile.
- Removing an editor while the title of a new idea is refused leaves no empty idea.
- A file with the ending `.constructor` is refused with a message instead of nothing happening.
- The document details say when a recovery copy is not possible or older than the document.

### For embedding

- `session.withdraw()` takes the last edit back without a trace. See [History](docs/core.md#history).
- The changes in `undo` events are frozen, like those of all other events.

## [0.2.1] - 2026-12-30

- The application starts with one idea instead of the sample. The sample is in the help (F1).
- The help (F1) shows the version and the commit that are running, with links to the user guide, the source on
  GitHub and the place to report problems. The document details show the commit too.
- A link to the application in a chat now shows a description and a picture. See
  [Previews of links](docs/deployment.md#previews-of-links).

## [0.2.0] - 2026-12-30

### The application

- New look: icons instead of words, one slim bar above the diagram and a status bar below. The diagram has
  the rest of the window.
- Light and dark colors can be chosen (Alt+T). Before, they always followed the system.
- F1 shows all keys.
- Everything can be reached with the keyboard: F6 goes from area to area, and arrow keys go through the
  buttons of a bar.
- Finding works with the usual keys, Ctrl+F and F3, in a field that opens above the diagram.
- Notes open beside the diagram with Shift+F2 or a click on the mark of an idea.
- The status bar shows the way to the active idea, the size of the document and the zoom. Document details
  (Alt+I) show more, such as what undo would do and whether a copy for recovery exists.
- "Sample" has moved into the help.

### The editor

- A small map while a part of the diagram is out of view, with the new option `map`.
- A clearer mark for notes. Pointing at it shows them, and the new option `onShowNotes` opens them.
- New keys: Alt+Left and Alt+Right move a branch out and in; +, − and 0 zoom; Ctrl with arrow keys pans.
- `editor.shortcuts` lists all keys, for a help page.
- Fixed: in WebKit, a change was sometimes not shown until the next key or pointer movement.

### Installing

- A container image for Docker, `russlank/brain-tornado`, with examples for Docker Compose, Traefik and
  Kubernetes. See [Running and deploying](docs/deployment.md), which also has every way to run it on your own
  computer.
- As before, `brain-tornado-app-0.2.0.tar.gz` has the application for any web host, and
  `npm install ./brain-tornado-0.2.0.tgz` installs the library.

### Documentation

- A [user guide](docs/user-guide.md) with pictures of every part of the application.

## [0.1.0] - 2026-12-30

The first version.

### The application

- Build a tree of ideas with the keyboard, the pointer or the toolbar, with undo and redo for every edit.
- Move branches by dragging them, with a preview of the place where they will land.
- Copy, cut, paste, duplicate, collapse and search. Write notes for each idea.
- Save and open JSON files. Import and export Markdown. Export the diagram as SVG.
- Get unsaved work back after a crash.
- Light and dark colors.

### The library

- `Editor` puts the diagram into any page, without a framework.
- The document engine and the file formats also work in Node.js.

### Known limitations

- Tested in the desktop versions of Chromium, Firefox and WebKit on Linux. Safari on a Mac, touch screens
  and screen readers have not been tried.
- One person at a time: there is no shared editing.
- The API may still change.

### Installing

- **Application:** unpack `brain-tornado-app-0.1.0.tar.gz` and copy the content of the folder to any static
  web host. It does not work when `index.html` is opened directly from the disk.
- **Library:** `npm install ./brain-tornado-0.1.0.tgz`. It is not in the npm registry.
- `sha256sum --check SHA256SUMS` tells whether the downloads are intact.
