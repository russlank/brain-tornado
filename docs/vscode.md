# BrainTornado in VS Code

With this extension, a `.braintornado` file opens in VS Code as a diagram. Your plans can then live beside the code that they
are about, in the same folder and under the same version control.

![A diagram in a tab of VS Code, with its toolbar and the notes.](images/vscode-light.png)

- [Install](#install)
- [Start a diagram](#start-a-diagram)
- [Work with it](#work-with-it)
- [Let an assistant help](#let-an-assistant-help)
- [See the text behind it](#see-the-text-behind-it)
- [What is different from the application](#what-is-different-from-the-application)
- [When something is not as expected](#when-something-is-not-as-expected)

## Install

You need VS Code 1.101 or later.

1. In VS Code, open the Extensions view with Ctrl+Shift+X.
2. Search for `BrainTornado` and choose **Install**.

Or install it from its page on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=russlank.brain-tornado). VS Code
updates it by itself.

**From a file**, for example without a connection, or for an editor that does not use the Marketplace: download
`brain-tornado-vscode-<version>.vsix` from the [releases](https://github.com/russlank/brain-tornado/releases), or make it from
the source with `npm ci` and `npm run build:vscode`; it is then in `dist/`. In the Extensions view, open the menu with the three
dots, choose **Install from VSIX…** and then the file. Or in a terminal:

```sh
code --install-extension brain-tornado-vscode-<version>.vsix
```

## Start a diagram

1. Choose **File**, **New File…** and then **BrainTornado Diagram**. Or press F1 and run **BrainTornado: New Diagram**.
2. Choose a folder and a name, such as `plan`. If a diagram with this name is there already, VS Code asks whether to
   overwrite it. It is only opened then, and keeps its content.

The new diagram has one idea with the name of the file. You can also make an empty file yourself; its name has to end in
`.braintornado`.

A file from the [application](user-guide.md) opens too, and the application opens files from VS Code. It is the same format.

## Work with it

The diagram has the same keys as the application:

| To                 | Do this                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------- |
| Add ideas          | Tab adds a child and Enter a sibling; type the title and press Enter                         |
| Rename             | F2 or a double-click                                                                         |
| Move a branch      | Drag it, or press Alt with an arrow key                                                      |
| Write notes        | Shift+F2                                                                                     |
| Refer to an idea   | R, then click the other idea                                                                 |
| Find               | Ctrl+F, then Enter or F3 for the next match                                                  |
| Search exactly     | `#food`, `#food\|#garden`, `-#done`, `"two words"` or `/20\d\d/`; Alt+O leaves the notes out |
| Tag ideas          | Write `#urgent` in a title or in notes. Click a tag below a title to see only its ideas      |
| Show only a part   | Ctrl+Shift+L, then a word or a tag; Escape in the field shows all                            |
| Export             | Ctrl+E, then Markdown or SVG; VS Code asks where to save                                     |
| Collapse or expand | Space, or Shift+Space for all levels; E and C show one level more or less of the whole tree  |
| Undo and redo      | The keys of VS Code: Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z                                      |
| See all keys       | ?, or the last button at the top                                                             |
| Save               | Ctrl+S, which also saves a title or notes that you are just typing                           |

The [user guide](user-guide.md#add-and-change-ideas) explains them with pictures.

The line at the bottom shows where the selected idea is in the tree and how far the diagram is zoomed. In a wide tab, it also
counts the ideas.

Alt+M hides the small map in the corner, or shows it again. This counts for all diagrams; it is the setting
**Brain Tornado: Show Map** of VS Code.

Everything about files works as you know it from VS Code: the dot for unsaved changes, automatic saving, and your unsaved work
after a restart. When the file changes outside, for example because you switch to another branch in Git, the diagram follows.
The colors follow the theme of VS Code.

![The same diagram in dark colors.](images/vscode-dark.png)

## Let an assistant help

Assistants in VS Code, such as Copilot in agent mode, can read and edit your diagrams too. The extension brings the tools for
that. [Work with an AI assistant](assistants.md) shows how, also for Claude Code.

## See the text behind it

The file is JSON inside. To see it, right-click the tab, choose **Reopen Editor With…** and then **Text Editor**. You can also have
both side by side; each follows the other.

## What is different from the application

Some things are left to VS Code, or are not in the extension:

- F1 opens the commands of VS Code, and F6 goes through the parts of its window. In the application, they open the help and go
  through the parts of the page.
- The list with details about the document is missing. VS Code shows most of it itself.
- The large buttons for phones are missing.

## When something is not as expected

| What you see                            | What to do                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| The file opens as text                  | Right-click the tab, **Reopen Editor With…**, **BrainTornado**                       |
| A message that the file cannot be shown | The file is damaged. **Open as text** shows what is in it. Nothing in it was changed |
| A key does something else               | Click into the diagram first. Keys work only there                                   |
| Undo goes back letter by letter         | You are typing a title or notes. Press Enter or leave the field first                |
