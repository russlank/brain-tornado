# Work with an AI assistant

An AI assistant can read and edit your `.braintornado` files. You can ask it to break down a goal, sort loose ideas, or write
notes, and see the result in the diagram.

- [What it can do](#what-it-can-do)
- [In VS Code](#in-vs-code)
- [In Claude Code](#in-claude-code)
- [In other programs](#in-other-programs)
- [Good to know](#good-to-know)
- [Safety and privacy](#safety-and-privacy)
- [When something is not as expected](#when-something-is-not-as-expected)

This works through a small program, an **MCP server**. MCP, the Model Context Protocol, is a common way to give tools to
assistants. The assistant starts the program on your computer and asks it to do things:

```mermaid
flowchart LR
    You[You] -->|"Add three risks"| Assistant[AI assistant]
    Assistant -->|"add_ideas"| Server["MCP server<br/>BrainTornado"]
    Server -->|checks and writes| File[("plan.braintornado")]
    File -->|changes by itself| Diagram["Open diagram<br/>in VS Code"]
```

## What it can do

| Tool               | What it does                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `read_ideas`       | Shows the tree or a branch, if wanted with the notes, or only the ideas that match and those above them  |
| `find_ideas`       | Lists the ideas whose title, notes or references match                                                   |
| `add_ideas`        | Adds one idea or whole branches with notes                                                               |
| `change_ideas`     | Changes titles and notes, adds to notes, and moves ideas with everything below them                      |
| `delete_ideas`     | Deletes ideas with everything below them                                                                 |
| `connect_ideas`    | Adds [references](user-guide.md#refer-to-another-idea) between ideas, or changes their arrows and labels |
| `disconnect_ideas` | Removes references                                                                                       |

You do not need these names. Ask in your own words, and name the file:

> Read plan.braintornado and add the risks that we have missed, with a short note for each.

> Sort the ideas below "Work" in launch.braintornado by what has to happen first.

> Connect each task in launch.braintornado with the tasks it depends on, and add to its notes why.

> Show me what is tagged #risk but not #done in launch.braintornado, and suggest what to do first.

Reading and finding follow the same rules as [the search field](user-guide.md#find), so you can give an assistant exactly what you
have typed there. Tags help it, too: it then reads a few ideas instead of the whole tree.

For a new diagram, ask for an empty file with a name that ends in `.braintornado`, and say what should be in it.

## In VS Code

[The extension](vscode.md#install) brings the server along. Assistants that use the tools of VS Code, such as Copilot in agent
mode, find it by themselves under the name **BrainTornado**. There is nothing to set up. VS Code may ask whether you trust
the server before it starts for the first time.

To see it, press F1 and run **MCP: List Servers**.

Keep the diagram open while the assistant works, and you can watch it. Ctrl+Z in the diagram takes back what it has done.

## In Claude Code

Claude Code needs the server as a file, and [Node.js](https://nodejs.org/) 22 or later. Download
`brain-tornado-mcp-<version>.mjs` from the [releases](https://github.com/russlank/brain-tornado/releases), from version 0.8.0 on, or make
it from the source with `npm ci` and `npm run build:vscode`. Put it in a place where it can stay. Then run this in the folder of your project:

```sh
claude mcp add brain-tornado -- node /path/to/brain-tornado-mcp-<version>.mjs
```

`claude mcp list` tells whether it is connected. The server can reach the files in the folder in which Claude Code runs.

## In other programs

Most programs with MCP have a settings file with entries like this one. The path after the program is the folder with your
files; there can be several.

```json
{
  "mcpServers": {
    "brain-tornado": {
      "command": "node",
      "args": ["/path/to/brain-tornado-mcp-<version>.mjs", "/path/to/my/plans"]
    }
  }
}
```

## Good to know

- **Save first.** The assistant sees the saved file, not what you have just typed. If both of you have changed it, VS Code does not
  save over the work of the assistant. It tells you and lets you compare.
- **The application in the browser** does not notice when a file changes. Open the file again to see what the assistant did.
- **Many changes are one step.** The assistant can change, move, connect or delete many ideas at once. If one of them does not fit,
  nothing is changed. In VS Code, one Ctrl+Z takes them all back.
- **Large trees** do not fit into one answer. The assistant then sees the upper levels of all branches, with the number of ideas that
  are missing below each, and reads on where it needs more.
- **Notes can grow.** Ask the assistant to add to the notes, and not to rewrite them, when it should leave your text alone.
- **Ids are shortened.** The assistant sees only the beginning of the id of an idea, as Git does with commits. The file has the
  complete ones.

## Safety and privacy

- The server reaches only `.braintornado` files in the folders that it was started with. In VS Code, these are the open folders.
- It makes no connections. But what it reads goes to the assistant, and so to the company that runs it.
- Each edit goes through the same checks as in the application. An edit that does not fit changes nothing, so an
  assistant cannot damage a file.
- It can delete ideas if you let it. Most assistants ask before they use a tool; read what they are going to do. A project
  under version control can always go back.

## When something is not as expected

| What you see                                  | What to do                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The assistant edits the JSON of the file      | Ask it to use the tools of BrainTornado. Check that the server is running                                  |
| "There is no file ..."                        | Give the path from the open folder, or the complete one                                                    |
| "... is outside of the folders that are open" | Open its folder, or name that folder when the server starts                                                |
| The assistant asks again for permission       | Some tools have other names since 0.9.0. Allow them once more                                              |
| VS Code does not list the server              | Open a folder, not only a single file, then open a diagram and look again. You need VS Code 1.101 or later |
