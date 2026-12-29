# Sharedgraph for Visual Studio Code

See who calls a function and what a change affects without leaving the editor. The answers come
from the code graph of your repository, through the
[`sharedgraph`](https://github.com/hector-ae21/ai_sharedgraph) command installed on your
computer.

## Requirements

- VS Code 1.105 or newer.
- `sharedgraph` 1.0.0 or newer, with the Node.js and Git it needs. See
  [how to install it](https://hector-ae21.github.io/ai_sharedgraph-docs/latest/getting-started/installation/).
- A repository with a graph, published in its store or built with `sharedgraph build`.
  `sharedgraph status` in the repository says which one it has.

## Commands

Place the cursor on a symbol and use the context menu of the editor or the command palette.

| Command | What it shows |
| --- | --- |
| Sharedgraph: Who Calls This | The places that call the function |
| Sharedgraph: What This Calls | The functions it calls |
| Sharedgraph: Impact of Changing This | Its callers by distance, with those in tests marked |
| Sharedgraph: Show Graph State | The details behind the status bar item |
| Sharedgraph: Refresh Graph State | Reads the state again |

The results appear in the **Sharedgraph** view of the panel, grouped by file. Selecting one opens
its file and line. When several definitions share the name, you choose one.

The status bar says whether the graph is up to date, behind, missing, or whether the command was
not found. It is read again when the branch or the commit of `HEAD` changes (through the built-in
Git extension), when you move to a file of another workspace folder and on request. It is not
polled.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `sharedgraph.path` | empty | Absolute path of the command. Empty finds it on `PATH`. A workspace cannot set it |
| `sharedgraph.deep` | `false` | Follow calls further than one step in Who Calls This and What This Calls |

## Limits

- A list shows at most 200 results, and says how many were left out.
- Results only open files inside the folders of the workspace.
- In a workspace with several folders, the folder of the active file is the one asked about.
- The extension is disabled in untrusted and virtual workspaces.

## Privacy

The extension has no telemetry and sends nothing over the network by itself. It runs the local
`sharedgraph` command with read-only commands (`--version`, `status`, `callers`, `calls` and
`impact`). That command may contact the Git store of your project to read or fetch a graph, as it
does when you run it in a terminal.

## License

[Apache-2.0](LICENSE)
