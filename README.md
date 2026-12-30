# BrainTornado

A local-first visual brainstorming editor. Ideas form an ordered tree that is edited directly on an
interactive SVG diagram, saved as JSON, and converted to and from Markdown. The editing engine is
framework-independent TypeScript, so that other applications can embed it.

**Status:** in development. Ideas can be edited on the diagram by keyboard, pointer and
toolbar, with undo. Documents are saved as JSON files, exchanged as Markdown and
exported as SVG. There is no automatic saving; the page asks before unsaved changes are lost. The name is a working name.

## Requirements

- Node.js 24, or 26 and later, with npm
- For browser tests: Docker, or a local Chromium (see [docs/development.md](docs/development.md))

## Commands

| Command                | Purpose                                                           |
| ---------------------- | ----------------------------------------------------------------- |
| `npm ci`               | Install the locked dependencies                                   |
| `npm run dev`          | Start the development server                                      |
| `npm run build`        | Build the static application into `dist/`                         |
| `npm run preview`      | Serve the built application locally                               |
| `npm test`             | Run the tests that need no browser                                |
| `npm run test:browser` | Build, then run the browser tests                                 |
| `npm run check:code`   | Run the format, lint, type and unit checks, which need no browser |
| `npm run check`        | Run every check: format, lint, types, tests, build, browser tests |

`dist/` uses relative URLs and works from any path on an ordinary static web host. The application
needs no server of its own.

## Documentation

- [Architecture](docs/architecture.md): responsibilities, dependency rules and design decisions
- [Document engine](docs/core.md): commands, undo, events and limits
- [Visual editor](docs/editor.md): embedding, controls, SVG export and behavior
- [File formats](docs/formats.md): JSON structure, Markdown rules and warnings
- [Development](docs/development.md): repository layout, tests and conventions

## License

[MIT](LICENSE). The application contains the Markdown parser markdown-it and the packages that it
needs. The build writes their licenses to `dist/licenses.md`. Development dependencies are listed in
`package.json`.
