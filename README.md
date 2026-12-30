# BrainTornado

A local-first visual brainstorming editor. Ideas form an ordered tree that is edited directly on an
interactive SVG diagram, saved as JSON, and converted to and from Markdown. The editing engine is
framework-independent TypeScript, so that other applications can embed it.

**Status:** in development. Ideas can be edited on the diagram by keyboard, pointer and
toolbar, with undo. Files, Markdown and automatic recovery are not implemented yet, so closing the
page loses the document. The name is a working name.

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
- [Visual editor](docs/editor.md): embedding, controls and behavior
- [Development](docs/development.md): repository layout, tests and conventions

## License

[MIT](LICENSE). The application has no runtime dependencies. Development dependencies are listed in `package.json`.
