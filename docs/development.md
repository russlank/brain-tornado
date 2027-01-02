# Developer guide

This guide takes you from a fresh checkout to a finished change. If the code is new to you, read
[How it works](how-it-works.md) first, and keep [Architecture](architecture.md) at hand for the parts and
their rules.

- [First steps](#first-steps)
- [Find your way in the code](#find-your-way-in-the-code)
- [Where to change what](#where-to-change-what)
- [The way of a change](#the-way-of-a-change)
- [Recipes](#recipes)
- [Tests](#tests)
- [Finding a fault](#finding-a-fault)
- [Documentation and pictures](#documentation-and-pictures)
- [Continuous integration](#continuous-integration)
- [Container images](#container-images)
- [Releases](#releases)
- [Updating dependencies](#updating-dependencies)
- [Conventions](#conventions)
- [Troubleshooting](#troubleshooting)

## First steps

You need Node.js 24, or 26 and later, and Docker for the browser tests.

```sh
npm ci                # the locked dependencies
npm run check:code    # format, lint, types, unit tests, library: everything without a browser
npm run dev           # the application, reloaded when a file is saved
```

Now make a small change to see that everything works. In `src/layout/tree-layout.ts`, look for
`DEFAULT_SPACING` and double the distance between levels. The application shows the wider diagram at
once. `npm test` still passes, because the unit tests do not rely on this distance. Then undo the change.

| Command                 | Purpose                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`           | Development server                                                                    |
| `npm run dev:server`    | The [server edition for testing](server.md#try-it-on-your-computer)                   |
| `npm test`              | Unit tests once; `npm run test:watch` repeats them on each save                       |
| `npm run format`        | Correct the formatting                                                                |
| `npm run typecheck`     | Check the types of all parts                                                          |
| `npm run lint`          | Check code rules and import boundaries                                                |
| `npm run test:browser`  | Build, then test in Chromium, Firefox and WebKit                                      |
| `npm run test:library`  | Pack the library and use it in a separate project                                     |
| `npm run check:code`    | All checks without a browser                                                          |
| `npm run check`         | All checks. Run it before you commit                                                  |
| `npm run test:image`    | Build the container image and test the application in it                              |
| `npm run build`         | The application in `dist/app/`                                                        |
| `npm run build:library` | The package in `dist/library/`                                                        |
| `npm run release:build` | The files of a [release](#releases) in `dist/release/`                                |
| `npm run build:vscode`  | The [extension for VS Code](vscode.md) and the [MCP server](assistants.md) in `dist/` |
| `npm run test:vscode`   | Build the extension and test it in a real VS Code                                     |
| `npm run measure`       | [Performance](performance.md) measurements                                            |
| `npm run docs:images`   | Take the pictures of the documentation again                                          |

## Find your way in the code

```text
src/index.ts      public API of the package; src/headless.ts is the part without the editor
src/<part>/       the parts, each with an index.ts as its only entrance
src/app/          the application, a host like any other; index.html is its page
src/ui/           what the application and the extension share: bars, search, help, notes
src/service-worker/  keeps the files of the application on the device
tests/<part>/     unit tests (*.test.ts), run by Vitest in Node.js
tests/browser/    browser tests (*.spec.ts), run by Playwright
                  fixture/ is a bare page with editors, diagram.ts has the helpers
tests/docs/       checks the links and the quoted code of the documentation
tests/images/     takes the pictures of the documentation
tests/measure/    performance measurements
tests/vscode/     tests the extension in a real VS Code
tests/server/     tests the interface of the server example
mcp/              the server for AI assistants
vscode/           the extension: host/ runs beside VS Code, webview/ is the page in the tab
examples/         programs that use only the public API, and sample documents; see its README.md
scripts/          helpers of the npm commands and the pipelines
deploy/           container image, Docker Compose and Kubernetes examples
tsconfig/         type settings, one file for each group of parts
dist/             everything that is built; not in Git
```

To get to know the code, read these files in this order. They are the main road through the program:

1. `src/core/model/node.ts`: what a document is
2. `src/core/commands/types.ts`: everything that can happen to it
3. `src/core/session/session.ts`: the document over time
4. `src/renderer-svg/svg-diagram.ts`: from the document to elements
5. `src/editor/editor.ts`: how the parts are connected
6. `src/editor/actions.ts`: what the user can do

To see the same engine on a server, go on with the [server example](../examples/server/README.md#read-the-code).

## Where to change what

| You want to change                  | Start in                                | Tests in                                        |
| ----------------------------------- | --------------------------------------- | ----------------------------------------------- |
| What a key does                     | `src/editor/default-keys.ts`            | `tests/browser/editing.spec.ts`                 |
| What the user can do                | `src/editor/actions.ts`                 | `tests/browser/editing.spec.ts`                 |
| How the document can change         | `src/core/commands/`                    | `tests/core/commands.test.ts`                   |
| The rules for a valid document      | `src/core/model/`                       | `tests/core/document.test.ts`                   |
| Undo, events, unsaved changes       | `src/core/session/`                     | `tests/core/session.test.ts`                    |
| Taking in changes of other sessions | `src/core/commands/received-changes.ts` | `tests/core/several-sessions.test.ts`           |
| What the package makes public       | `src/headless.ts`, `src/index.ts`       | `scripts/test-library.sh`                       |
| Tags, and what a search finds       | `src/core/model/tags.ts`, `query.ts`    | `tests/core/query.test.ts`, `tags.test.ts`      |
| Positions and distances             | `src/layout/tree-layout.ts`             | `tests/layout/tree-layout.test.ts`              |
| Line breaks in titles               | `src/layout/wrap-text.ts`               | `tests/layout/wrap-text.test.ts`                |
| Where a dragged branch lands        | `src/layout/drop-place.ts`              | `tests/layout/drop-place.test.ts`               |
| When a movement counts as a drag    | `src/interaction/`                      | `tests/browser/editing.spec.ts`                 |
| Gestures with fingers               | `src/interaction/touch-input.ts`        | `tests/browser/touch.spec.ts`                   |
| The layout for phones               | `src/app/small-screen.ts`, `app.css`    | `tests/browser/app-small-screen.spec.ts`        |
| Colors, fonts, sizes in the diagram | `src/renderer-svg/style.ts`             | `tests/browser/app-accessibility.spec.ts`       |
| The elements of an idea             | `src/renderer-svg/node-element.ts`      | `tests/browser/editor.spec.ts`                  |
| The exported picture                | `src/renderer-svg/export-svg.ts`        | `tests/browser/export.spec.ts`                  |
| Selection, collapsing, filter, zoom | `src/view/`                             | `tests/view/`                                   |
| A file format                       | `src/formats/`                          | `tests/formats/`                                |
| The small map                       | `src/renderer-svg/overview-map.ts`      | `tests/browser/overview.spec.ts`                |
| Keys of the application             | the commands in `src/app/main.ts`       | `tests/browser/app-interface.spec.ts`           |
| Files, recovery, settings           | `src/app/`, `index.html`                | `tests/browser/app*.spec.ts`                    |
| Buttons, search, help, notes        | `src/ui/`, both pages with `index.html` | `tests/browser/app*.spec.ts`, `tests/vscode/`   |
| The extension for VS Code           | `vscode/`                               | `tests/vscode/`                                 |
| What AI assistants can do           | `mcp/tools.ts`                          | `tests/mcp/tools.test.ts`                       |
| The server example                  | `examples/server/`                      | `tests/server/`, `tests/browser/server.spec.ts` |

## The way of a change

1. **Find the owner.** Decide which part is responsible. The column "Must not know" in
   [Architecture](architecture.md#the-parts) helps when two seem possible.
2. **Start with a test** at the lowest level that can show the behavior. A rule about data needs no
   browser.
3. **Change the code**, with `npm run test:watch` running beside it.
4. **Try it** in the application, also with the keyboard alone and in dark colors.
5. **Update the documentation** if users, hosts or developers would notice the change. If it changes a
   [design decision](decisions.md), change the reasons there too.
6. **Run `npm run check`.**

If a change needs edits in many parts, stop and think again. Often one part knows something that it should
not have to know, and fixing that first makes the change small.

## Recipes

Each recipe is a complete change that was tried with the tests shown. They are examples and not part of
the program.

### Add an action

_Goal: Alt+S sorts the children of the active idea by title._ The core can already move several branches
at once, so no new command is needed. Add an entry to the table in `src/editor/actions.ts`:

```ts
'sort-children': {
  label: 'Sort children',
  isAvailable: () => session.document.childrenOf(active() ?? '').length > 1,
  run: () => {
    const parentId = active();
    if (parentId === undefined) return;
    const nodeIds = session.document
      .childrenOf(parentId)
      .toSorted((a, b) => a.title.localeCompare(b.title))
      .map(({ id }) => id);
    execute({ type: 'move-branches', nodeIds, parentId }, 'Sort children');
  },
},
```

Give it a key in `src/editor/default-keys.ts`, and a button in `index.html` if it deserves one:

```ts
{ key: 's', alt: true, action: 'sort-children' },
```

```html
<button
  type="button"
  data-action="sort-children"
  data-icon="move-down"
  aria-label="Sort children"
></button>
```

The help lists every action in a group. `npm run typecheck` asks you for it in `src/ui/help-list.ts`:

```ts
'sort-children': 'Move',
```

The name of the action is now part of the type `ActionName`, so a spelling mistake in the key table does
not compile. The button needs no code: it is connected through `data-action`, disabled through
`isAvailable`, and its tooltip shows the key. The icons are in `src/ui/icons.ts`. Test it in `tests/browser/editing.spec.ts`:

```ts
test('sorts children in one undo step', async ({ page }) => {
  await open(page, tree({ root: ['c', 'a', 'b'], c: ['x'] }));
  await page.locator('#one svg').focus();
  await page.keyboard.press('Alt+s');
  expect(await outline(page)).toBe('root(a b c(x))');
  await page.keyboard.press('Control+z');
  expect(await outline(page)).toBe('root(c(x) a b)');
});
```

Finally, add the key to the [table of controls](editor.md#controls).

### Add a command

_Goal: remove an idea but keep its children, which take its place._ This changes the document in a new
way that hosts may want too, so it belongs in the core. Describe it in `src/core/commands/types.ts`:

```ts
/** Removes a node and puts its children in its place. */
| { readonly type: 'dissolve-node'; readonly nodeId: NodeId }
```

`npm run typecheck` now leads you to the next place: _Property '"dissolve-node"' is missing in type … but
required in type 'Handlers'_. Add the handler in `src/core/commands/handlers.ts`:

```ts
'dissolve-node': (draft, { nodeId }) => {
  const { parentId, index } = requirePlace(draft, nodeId, 'The root cannot be dissolved.');
  const { children } = requireNode(draft, nodeId);
  if (children.length > 0) moveBranches(draft, children, parentId, index);
  draft.removeBranch(nodeId);
  return undefined;
},
```

A handler changes only the draft, and the `require…` functions reject what is not possible. **Undo, redo,
events and drawing work already**, because they are based on the changed nodes. Two rows in the table of
`tests/core/commands.test.ts` test it, where `root(a b)` stands for a root with two children:

```ts
['dissolve', { type: 'dissolve-node', nodeId: 'a' }, 'root(a1 a2 a3 b(b1) c)'],
['dissolve a leaf', { type: 'dissolve-node', nodeId: 'c' }, 'root(a(a1 a2 a3) b(b1))'],
```

Add it to the [table of commands](core.md#commands). An action for the user is the first recipe.

### Add a file format

_Goal: open outlines that are indented with tabs._ A format is one object with `decode` and `encode`.
Create `src/formats/outline.ts`:

```ts
import { createRandomId, type DocumentSnapshot, type IdeaNode } from '../core/index.ts';
import { checkedDocument } from './checked-document.ts';
import { failure, type DecodeOptions, type DecodeResult, type DocumentCodec } from './codec.ts';

/** One idea on each line, indented with tabs. It has only titles. */
export const outlineCodec: DocumentCodec = { decode, encode };

function decode(source: string, options: DecodeOptions = {}): DecodeResult {
  const { fallbackTitle = 'Untitled', createId = createRandomId } = options;
  const nodes: Record<string, IdeaNode> = {};
  const add = (title: string) => {
    const id = createId();
    nodes[id] = { id, title, children: [] };
    return id;
  };
  const rootId = add(fallbackTitle);
  // The last idea on each level, from the root down to the current line.
  const path = [rootId];
  for (const line of source.split(/\r?\n/)) {
    const title = line.trimStart();
    if (title === '') continue;
    const level = line.length - title.length + 1;
    const parent = nodes[path[level - 1] ?? ''];
    if (!parent) return failure('invalid-syntax', `"${title}" is indented too far.`);
    const id = add(title);
    nodes[parent.id] = { ...parent, children: [...parent.children, id] };
    path.splice(level, path.length, id);
  }
  return checkedDocument({ documentId: createId(), rootId, nodes }, []);
}

function encode(document: DocumentSnapshot) {
  const lines = document.descendantsOf(document.rootId).map((id) => {
    const indent = '\t'.repeat(document.ancestorsOf(id).length - 1);
    return indent + (document.get(id)?.title ?? '').replace(/\s+/g, ' ');
  });
  return { ok: true, text: `${lines.join('\n')}\n`, diagnostics: [] } as const;
}
```

Two things matter. `failure` reports what is wrong instead of throwing, and `checkedDocument` checks the
result against all rules, so a mistake here can never produce a damaged document. Export the codec from
`src/formats/index.ts`, and add it to `CODECS` in `src/app/document-files.ts` to open such files. Test
that a document survives both directions, in `tests/formats/outline.test.ts`:

```ts
test('keeps titles and hierarchy', () => {
  const source = 'Herbs\n\tMint\n\t\tPeppermint\nFlowers\n';
  const decoded = outlineCodec.decode(source, { fallbackTitle: 'Garden' });
  if (!decoded.ok) throw new Error(decoded.diagnostics[0]?.message);
  expect(decoded.document.get(decoded.document.rootId)?.title).toBe('Garden');
  expect(outlineCodec.encode(decoded.document)).toMatchObject({ ok: true, text: source });
});
```

This format drops notes without saying so. A real one has to add a warning to `diagnostics`, as the
Markdown export does.

### Add a part

Create `src/<part>/index.ts`, add the folder to `tsconfig/headless.json` or `tsconfig/browser.json`, and
list in `eslint.config.js` what it may import. Prefer headless: such a part is easier to test and usable
in Node.js.

## Tests

```mermaid
flowchart TD
    Q1{Does the behavior need<br/>a page, a pointer or keys?}
    Q1 -->|no| Unit["Unit test<br/>tests/part, npm test"]
    Q1 -->|yes| Q2{Is it about the editor<br/>or about the application?}
    Q2 -->|editor| EditorTest["Browser test with a bare page<br/>editor, editing, export, server"]
    Q2 -->|application| AppTest["Browser test with the production build<br/>app, app-files, app-search, ..."]
```

**Unit tests** build documents with small helpers, so that a test shows its tree in one line:

```ts
const document = snapshotOf(tree({ root: ['a', 'b'], a: ['a1'] }));
expect(outline(document)).toBe('root(a(a1) b)');
```

`random-edits.test.ts` runs many random commands and checks after each that the tree is valid and that
undo restores the exact content. It finds combinations that nobody would think of testing.

**Browser tests** use a real browser, not simulated handlers. `npm run test:browser` builds the application
and runs two groups in the Playwright container image that matches the installed version, each in
Chromium, Firefox and WebKit: `app` tests the production build, and `editor` tests editors in a bare page, and also the
[server example](../examples/server/README.md) with two pages at the same time.
The first run downloads that image, which is several gigabytes. Arguments go to Playwright:

```sh
npm run test:browser -- --project=editor-firefox             # one group in one browser
npm run test:browser -- --project=editor-chromium -g "sorts" # tests by name
```

To use local browsers instead of the container:

```sh
npx playwright install --with-deps chromium firefox webkit
BROWSER_TESTS=local npm run test:browser
```

Rules for browser tests:

- They must not depend on the speed of the machine, because the CI server is slower than most development
  machines. Wait for a visible result instead of a time, and let the test itself decide the order of
  overlapping work. To try a test on a slow machine, run the container with `--cpus 2` and Playwright
  with `--repeat-each`.
- Look for elements as a user does, by role and name.
- A test may skip a browser only when Playwright cannot do there what the test needs. Input methods, for
  example, can be simulated only in Chromium.

**Fingers.** Playwright itself can only tap. `touch.spec.ts` therefore reports the other movements as a browser would, in all
three browsers, and one test uses several real touch points in Chromium. What no test can show is a keyboard on a
screen, the feeling of a gesture, and how a phone chooses files. To try that, connect the phone to the same network and run:

```sh
npm run build
npm run preview -- --host    # prints an address for other devices
```

Anyone in that network can then open the page, so stop it afterwards. The address has no HTTPS, so installing and recovery do
not work there.

**VS Code.** `npm run test:vscode` builds the extension, installs it into a real VS Code and works with it as a user does. It runs in
the same container image as the browser tests. The first run also downloads VS Code. Unit tests in the same folder check what
needs no VS Code. To try the oldest version that the extension supports:

```sh
VSCODE_VERSION=1.101.0 npm run test:vscode
```

To try your changes yourself, run `npm run build:vscode` and [install the file](vscode.md#install).

**AI assistants.** `tests/mcp/` uses the tools and the protocol without an assistant. To try the server by hand, give it a message:

```sh
echo '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"read_ideas","arguments":{"file":"product-launch.braintornado"}}}' \
  | node mcp/main.ts examples/documents
```

**Accessibility.** `app-accessibility.spec.ts` checks the page with
[axe-core](https://github.com/dequelabs/axe-core) in its main states, in light and dark colors, and
measures the contrast of the diagram itself, which axe does not judge. Add new dialogs and menus there.
Such tools find only a part of the problems, so also try new controls with the keyboard alone.

## Finding a fault

Follow the [loop](how-it-works.md#the-loop) and find the first place where something is wrong:

| Question                   | How to see it                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| Did the action run?        | Breakpoint in `Editor.run`; `canRun` tells whether it is available                          |
| Was the command accepted?  | `session.execute` returns `error.code` and `error.message`                                  |
| Is the document right?     | Save as JSON and read `children`                                                            |
| Is the layout right?       | Compare `transform` of `[data-node-id="…"]` in the browser's inspector with what you expect |
| Is only the picture wrong? | Reload. If it is right then, the fault is in the comparison of the renderer                 |

To watch the document, add this temporarily in `src/app/main.ts` after the session is created:

```ts
session.subscribe((event) => console.log(event.type, event));
```

When a browser test fails, Playwright prints the expected and the real value and the line. Its output
files are in `dist/test-results/`.

## Documentation and pictures

| Page                                                                   | Question that it answers                          |
| ---------------------------------------------------------------------- | ------------------------------------------------- |
| `README.md`                                                            | What is this, and how do I start?                 |
| `docs/user-guide.md`                                                   | How do I work with the application?               |
| `docs/deployment.md`                                                   | How do I run it, for myself or for others?        |
| `docs/how-it-works.md`                                                 | What happens between a key press and the picture? |
| `docs/architecture.md`                                                 | Which parts are there, and which rules?           |
| `docs/decisions.md`                                                    | Why this way?                                     |
| `docs/development.md`                                                  | How do I change it?                               |
| `docs/core.md`, `editor.md`, `formats.md`, `embedding.md`, `server.md` | How do I use it from my code?                     |
| `docs/performance.md`                                                  | How fast is it?                                   |
| `examples/README.md`, `examples/server/README.md`                      | What do the examples show, and how do I try them? |
| `docs/vscode.md`                                                       | How do I work in VS Code?                         |
| `docs/assistants.md`                                                   | How does an AI assistant work on my diagrams?     |
| `vscode/README.md`                                                     | What is this extension? Shown in VS Code          |
| `deploy/dockerhub/README.md`                                           | What is this image? Shown on Docker Hub           |

**Quoted code cannot become outdated.** A comment before an excerpt names the file it comes from:

```md
<!-- source: src/view/camera.ts -->
```

`tests/docs/docs.test.ts` fails when that file no longer contains the excerpt. It ignores spaces and line
breaks. Copy the new code, and check whether the text around it is still true. The same test checks
links between the pages and to files.

**Pictures** are taken from the running application, those of the user guide by
`tests/images/user-guide.spec.ts`, those of a phone by
`tests/images/phone.spec.ts`, those of the server example by `tests/images/server.spec.ts`, and the others by
`tests/images/images.spec.ts`. After a visible change, run
`npm run docs:images` and look at the results before you commit them. Without a visible change, the files stay
the same: they are made without the commit that the help otherwise shows. The picture for [previews of links](deployment.md#previews-of-links),
`src/app/link-preview.jpg`, is made in the same way. The pictures of VS Code need
`DOCS_IMAGES=1 npm run test:vscode -- images`. They also change when VS Code does. The names beside the buttons are read from the real buttons, and the layout picture is drawn from the
real layout engine.

## Continuous integration

Woodpecker runs all checks. GitHub Actions can run the same ones, but is switched off at present:

| Server         | File                                                      | Runs on                                            |
| -------------- | --------------------------------------------------------- | -------------------------------------------------- |
| Woodpecker     | [.woodpecker/ci.yaml](../.woodpecker/ci.yaml)             | Every push, pull request and tag                   |
| GitHub Actions | [.github/workflows/ci.yaml](../.github/workflows/ci.yaml) | Pushes to `main`, pull requests, tags, and by hand |

```mermaid
flowchart LR
    Push[Push, pull request, tag] --> Code["code<br/>npm run check:code<br/>Node.js 24"]
    Code --> Browser["browser<br/>npm run test:browser<br/>all three engines"]
    Browser --> VSCode["vscode<br/>npm run test:vscode"]
    Push --> Deploy["compose, kubernetes<br/>examples in deploy/"]
```

These are the commands that you run locally, so the files stay short. If you add a check, add it to the npm
command and not to these files. The checks publish nothing.

Only Woodpecker checks the extension in VS Code and the examples in `deploy/`. To check them yourself, run `scripts/check-compose.sh`, and
`scripts/check-kubernetes.sh` if you have `kubeconform`.

## Container images

When the checks are green, [.woodpecker/publish.yaml](../.woodpecker/publish.yaml) builds the
[container image](deployment.md#the-image):

```mermaid
flowchart LR
    Branch[Push to a branch] --> Checks[All checks]
    Tag[Release tag] --> Checks
    Checks --> Build["Build once<br/>amd64 and arm64"]
    Build --> Registry["Registry of the project<br/>registry.digixoil.se"]
    Registry -->|"releases only: copy"| Hub["Docker Hub<br/>image and page"]
```

| Pushed                    | Tags of the image             | Where                                |
| ------------------------- | ----------------------------- | ------------------------------------ |
| `main`                    | `dev`                         | `registry.digixoil.se/brain-tornado` |
| `feature/map`, `fix/zoom` | `feature-map`, `fix-zoom`     | the same                             |
| Tag `v1.2.3`              | `1.2.3`, `1.2`, `1`, `latest` | the same, then copied to Docker Hub  |
| Tag `v1.2.3-rc.1`         | `1.2.3-rc.1`                  | `registry.digixoil.se/brain-tornado` |

A release is built once and copied, so both places have exactly the same image. The page on Docker Hub is
[deploy/dockerhub/README.md](../deploy/dockerhub/README.md); do not edit it there, because the next release
replaces it.

The pipeline needs four Woodpecker secrets: `digixoil_registry_username`, `digixoil_registry_password`,
`dockerhub_username` and `dockerhub_token`. The last one is an access token of Docker Hub with the scope "Read,
Write, Delete", which is needed to change the page.

## Releases

A tag such as `v0.1.0` starts the checks and then [.woodpecker/release.yaml](../.woodpecker/release.yaml):

```mermaid
flowchart LR
    Tag[Tag v0.1.0] --> Checks[All checks]
    Checks --> Build["release:build<br/>tag = version?<br/>build the files"]
    Build --> Draft["release:draft<br/>draft on GitHub"]
    Draft --> Person{A person looks<br/>at the draft}
    Person -->|publishes it| Public[Public release]
```

To make a release:

1. Set the version with `npm version 0.2.0 --no-git-tag-version`. Before 1.0.0, raise the second number for
   new features and changes of the API, and the third for corrections.
2. Describe the changes in [CHANGELOG.md](../CHANGELOG.md) under a heading like `## [0.2.0] - 2027-01-31`.
   This section becomes the text of the release.
3. Set the same version in `deploy/`: search for the old number there. `node scripts/check-release.ts v0.2.0`
   tells whether everything fits together, and the pipeline refuses a tag for which it does not.
4. Run `npm run docs:images`, because some pictures show the version, and `DOCS_IMAGES=1 npm run test:vscode -- images` for those
   of VS Code. Look at what has changed. Then run `npm run check` and commit.
5. Push the commit to both servers and wait until the checks are green.
6. Make the tag with `git tag -a v0.2.0 -m "BrainTornado 0.2.0"`, and push it to both servers.
   **This publishes the container image on Docker Hub** when the checks have passed.
7. Open the draft on GitHub, try the files, and publish it.
8. Upload the `.vsix` file of the release to the [Marketplace](https://marketplace.visualstudio.com/manage) of VS Code. A version
   can be uploaded only once.

| File                                  | Content                               |
| ------------------------------------- | ------------------------------------- |
| `brain-tornado-app-<version>.tar.gz`  | The application for a static web host |
| `brain-tornado-<version>.tgz`         | The library for `npm install`         |
| `brain-tornado-vscode-<version>.vsix` | The extension for VS Code             |
| `brain-tornado-mcp-<version>.mjs`     | The server for AI assistants          |
| `SHA256SUMS`                          | Checksums of all                      |

`npm run release:build` makes the same files in `dist/release/` on your computer. The pipeline needs the
Woodpecker secret `brain_tornado_release_token`, a fine-grained GitHub token for only this repository with the
permission "Contents: read and write". It never replaces an existing release. If a run stops halfway,
delete the draft on GitHub and start the pipeline again.

## Updating dependencies

All versions are exact. Update one dependency at a time and run `npm run check`.

- **`@playwright/test`**: change the version of the image in `.woodpecker/ci.yaml` too. Locally and
  on GitHub it follows by itself.
- **`markdown-it`** is the only package that is delivered with the application. Read its release notes,
  because it handles untrusted text.
- **Node.js**: the versions in `package.json` (`engines`), the files in `.woodpecker/`,
  `.github/workflows/ci.yaml` and `deploy/docker/Dockerfile` belong together.
- **GitHub actions** are pinned to a commit, with the version in a comment. Change both.

## Conventions

### Design

- Each module has one reason to change. Split a file when it starts to serve two purposes.
- Extend by adding, not by editing many places. If a new feature needs changes all over the code,
  improve the boundary first.
- Ask only for what is needed, and pass in what can differ, such as the function that makes IDs.
- Dependencies point towards the core.
- Prefer the simplest code that is correct. Add an abstraction when a second use needs it.

[Architecture](architecture.md#principles-and-the-code-behind-them) shows each of these in the code.

### Code

- Import source files with their `.ts` extension, and other parts only through their `index.ts`.
- Treat imported files and all idea text as untrusted: write them to the page as text, never as HTML.
- Add a dependency only when it clearly beats a small implementation. Record the reason in
  [Design decisions](decisions.md) and pin the exact version.
- Comments explain why, not what.

## Troubleshooting

| Symptom                                                              | Cause and remedy                                                                                     |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run test:browser` cannot connect to Docker                      | Start Docker, or use local browsers with `BROWSER_TESTS=local`                                       |
| Browser tests show old behavior after a direct `npx playwright test` | It tests the last build. Use `npm run test:browser`, which builds first                              |
| ESLint refuses an import between parts                               | The import crosses a boundary. Import from `index.ts`, or see [the parts](architecture.md#the-parts) |
| `document` is unknown in `src/core` or `src/layout`                  | These parts have no browser types on purpose. Pass the value in                                      |
| The documentation test reports an outdated excerpt                   | Copy the new code into the page and read the text around it                                          |
| A test passes alone but fails on the CI server                       | It probably depends on speed. Repeat it with `--cpus 2`                                              |
| The diagram is empty in your own page                                | The container has no height. Give it one                                                             |
