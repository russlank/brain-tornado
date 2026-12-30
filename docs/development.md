# Development

## Repository layout

```text
src/index.ts     the public API of the package
src/<part>/      the parts described in architecture.md, each with an index.ts as its interface
tests/<part>/    tests that need no browser (*.test.ts)
tests/browser/   Playwright tests (*.spec.ts); fixture/ is a page that embeds editors, diagram.ts has the helpers
examples/        an application that uses only the public API, and sample documents
tests/measure/   performance measurements, see performance.md
scripts/         helper scripts used by npm commands
docs/            documentation
```

To add a part, create `src/<part>/index.ts`, add it to `tsconfig.headless.json` or
`tsconfig.browser.json`, and list what it may import in `eslint.config.js`.

## Before committing

Run `npm run check`. It runs all checks and stops at the first failure. `npm run format` fixes
formatting.

## Browser tests

`npm run test:browser` builds the application and runs two groups of tests in the Playwright container
image that matches the installed version, each in Chromium, Firefox and WebKit: `app` tests the
production build, and `editor` tests editors embedded in a bare page. The first run downloads that
image, which is several gigabytes. Arguments go to Playwright, for example one group in one browser:

```sh
npm run test:browser -- --project=editor-firefox
```

To use local browsers instead:

```sh
npx playwright install --with-deps chromium firefox webkit
BROWSER_TESTS=local npm run test:browser
```

Tests must not depend on the speed of the machine, because the CI server is slower than most
development machines. Wait for a visible result instead of a time, and let the test itself decide the
order of overlapping work. To try a test on a slow machine, run the container with `--cpus 2` and
Playwright with `--repeat-each`.

A test may skip a browser only when Playwright cannot do there what the test needs. Input methods, for
example, can be simulated only in Chromium.

## Accessibility

`app-accessibility.spec.ts` checks the page with [axe-core](https://github.com/dequelabs/axe-core) in
its main states, in light and dark colors, and measures the contrast of the diagram itself, which axe
does not judge. Add new dialogs and menus there. Such tools find only a part of the problems, so also try
new controls with the keyboard alone.

## Continuous integration

Woodpecker runs [.woodpecker/ci.yaml](../.woodpecker/ci.yaml) on every push, pull request and tag:
`npm run check:code` on Node.js 24, then the browser tests with all three engines in the Playwright
image. It publishes
nothing. When `@playwright/test` is updated, update the image version in that file too.

## Conventions

### Design

- Each module has one reason to change. Split a file when it starts to serve two purposes.
- Extend by adding, not by editing many places. If a new feature needs changes all over the code,
  improve the boundary first.
- Depend on the narrowest interface that is enough, and hand in what varies, such as ID generation.
- Dependencies point towards the core. The boundaries in [architecture.md](architecture.md) are
  checked by tools; add a check when a new part is added.
- Prefer the simplest code that is correct. Add an abstraction when a second use needs it.

### Code

- Import source files with their `.ts` extension.
- Core, layout and format code is tested without a browser. Pointer, keyboard and rendering behavior
  is tested in a real browser, not with simulated handlers.
- Treat imported files and all idea text as untrusted: write them to the page as text, never as HTML.
- Add a dependency only when it clearly beats a small implementation. Record the reason in
  [architecture.md](architecture.md) and pin the exact version.
- Explain consequential design decisions, with their reasons, in [architecture.md](architecture.md).
