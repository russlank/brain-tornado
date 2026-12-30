# Development

## Repository layout

```text
src/core/        headless document engine: no DOM, no packages
src/app/         the web application
tests/core/      tests that run in Node.js without a DOM (*.test.ts)
tests/browser/   Playwright tests of the production build (*.spec.ts)
scripts/         helper scripts used by npm commands
docs/            documentation
```

Folders for the other parts described in [architecture.md](architecture.md) are added together with
their first code.

## Before committing

Run `npm run check`. It runs all checks and stops at the first failure. `npm run format` fixes
formatting.

## Browser tests

`npm run test:browser` builds the application and tests the result in the Playwright container image
that matches the installed version. The first run downloads that image, which is several gigabytes.

To use local browsers instead:

```sh
npx playwright install --with-deps chromium
BROWSER_TESTS=local npm run test:browser
```

Only Chromium is configured at present.

## Continuous integration

Woodpecker runs [.woodpecker/ci.yaml](../.woodpecker/ci.yaml) on every push, pull request and tag:
`npm run check:code` on Node.js 24, then the browser tests in the Playwright image. It publishes
nothing. When `@playwright/test` is updated, update the image version in that file too.

## Conventions

- Import source files with their `.ts` extension.
- Core, layout and format code is tested without a browser. Pointer, keyboard and rendering behavior
  is tested in a real browser, not with simulated handlers.
- Treat imported files and all idea text as untrusted: write them to the page as text, never as HTML.
- Add a dependency only when it clearly beats a small implementation. Record the reason in
  [architecture.md](architecture.md) and pin the exact version.
- Explain consequential design decisions, with their reasons, in [architecture.md](architecture.md).
