# Examples

Small programs to read, run and copy from. They use BrainTornado the way any other program would: only through the public
API of the package. None of them is part of the released application.

| Example                        | Shows                                                                      | Start                                                      |
| ------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [embedding](embedding/main.ts) | Two independent editors in a page of your own, with buttons and events     | `npm run dev`, then open `/examples/embedding/index.html`  |
| [server](server/README.md)     | A document on a server that several windows and programs edit              | `npm run dev:server`, then open <http://localhost:5180>    |
| [documents](documents)         | Two sample files, one in the format of the application and one in Markdown | Open them in the application, or drop them into its window |

Run `npm ci` once before you start one; the [developer guide](../docs/development.md#first-steps) tells what you need.

## Embedding

![Two editors on one page, each with its own buttons and its content as Markdown below.](../docs/images/embedding.png)

The page has two places for an editor, and the same function fills both. Read
[main.ts](embedding/main.ts) from top to bottom. It shows how to:

1. open a session and put an editor on it
2. run actions of the editor from your own buttons, and disable a button while its action is not possible
3. edit the document from your own code, which the user can undo
4. react to each change of the document, here by showing it as Markdown
5. remove an editor without leaving anything behind

[Embedding](../docs/embedding.md) explains each step, and [Visual editor](../docs/editor.md) lists everything that an
editor can do.

## Server

[Its own page](server/README.md) has a tour to try out, pictures of how it works, and the description of its interface.
It is for testing on your own computer, and not a server for real use.

## Use an example in your own project

In this repository, `brain-tornado` is an alias for the source files. In your project, [install the
package](../docs/embedding.md) and keep the imports as they are. Two files of the server import from `src/headless.ts`
instead, because Node.js does not know the alias. Write `brain-tornado/headless` there. The server needs a package that
is newer than version 0.6.1; until there is one, build it with `npm pack`.
