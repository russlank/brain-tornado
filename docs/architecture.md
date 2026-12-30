# Architecture

This document describes the intended structure and the decisions made so far. Only the build
skeleton exists today; each part below is marked with its state.

## Principles

- **One authoritative document.** The diagram, its geometry and all text formats are derived from
  the document and never hold their own copy of the content.
- **Headless core.** The document engine knows nothing about browsers, SVG, files or Markdown.
- **One way to change data.** Every document change is a command run in a transaction. A failed
  command changes nothing.
- **Local-first.** Editing needs no account, server or network connection.

## Parts

| Part         | Folder              | Responsibility                                                          | State               |
| ------------ | ------------------- | ----------------------------------------------------------------------- | ------------------- |
| Core         | `src/core/`         | Document model, commands, transactions, history, session, change events | Schema version only |
| Layout       | `src/layout/`       | Positions from tree structure and measured sizes; no DOM                | Planned             |
| View state   | `src/view/`         | Selection, focus, collapsed branches and camera, for each view          | Planned             |
| SVG renderer | `src/renderer-svg/` | Scene, text measurement, geometry cache                                 | Planned             |
| Interaction  | `src/interaction/`  | Pointer and keyboard input translated into commands and view changes    | Planned             |
| Formats      | `src/formats/`      | JSON and Markdown codecs with diagnostics                               | Planned             |
| Editor       | `src/editor/`       | Connects the parts; the public embedding API                            | Planned             |
| Application  | `src/app/`          | Shell, menus, dialogs, file access                                      | Placeholder page    |

```mermaid
flowchart TD
    App[Application or other host] --> Editor[Editor: public API]
    Editor --> Interaction[Interaction]
    Editor --> Renderer[SVG renderer]
    Editor --> View[View state]
    Editor --> Formats[JSON and Markdown codecs]
    Interaction --> View
    Interaction --> Core[Headless core]
    Renderer --> Layout[Layout]
    Renderer --> View
    Renderer --> Core
    Formats --> Core
    Layout --> Core
    View --> Core
```

An arrow means "may depend on". Nothing points out of the core.

## State ownership

| State        | Examples                                                 | Owner                        | Saved |
| ------------ | -------------------------------------------------------- | ---------------------------- | ----- |
| Document     | Ideas, notes, hierarchy, order                           | Document session in the core | Yes   |
| Presentation | Layout preference, persistent colors                     | Document                     | Yes   |
| View         | Selection, collapsed branches, zoom, an edit in progress | One editor view              | No    |
| Render cache | Sizes, positions, SVG elements                           | One renderer                 | No    |

View changes such as zooming or collapsing are not document edits and do not enter the undo history.

## Decisions

### One package with enforced boundaries

The repository is one npm package with a folder for each part, not a monorepo. There is one consumer
today, and separate packages would add versioning and build work without a benefit. The boundary that
matters most is checked by tools, not only by convention:

- `tsconfig.core.json` compiles `src/core` without the DOM library and rejects imports from other
  source folders.
- ESLint rejects package imports in `src/core`.

Splitting the core into its own package later is then mostly a matter of moving files.

### Toolchain

TypeScript in strict mode, Vite, npm with a lockfile, Vitest for tests without a browser, and
Playwright for tests in a real browser. All versions are exact. These are widely used tools that
build a static site without custom scripts.

TypeScript stays on 6.0 for now: the current `typescript-eslint` release does not support 6.1 or
later.

### Relative asset URLs

The build uses relative URLs so that one build works at a domain root and in a subfolder.
