# Sharedgraph for Visual Studio Code

See who calls a function and what a change affects without leaving the editor. The answers come
from the code graph of your repository, through the
[`sharedgraph`](https://github.com/hector-ae21/ai_sharedgraph) command installed on your
computer.

![Caller counts above two functions and the Call Chain view with its callers expanded](media/call-chain.png)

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
| Sharedgraph: Show Call Chain | The chain of callers or callees of the function, one step at a time |
| Sharedgraph: Show Callers and Callees Graph | A drawing of what surrounds the function |
| Sharedgraph: Show Path Between Functions | The shortest chain of calls from one function to another |
| Sharedgraph: Show Graph State | The details behind the status bar item |
| Sharedgraph: Refresh Graph State | Reads the state again |

## Lists

**Who Calls This**, **What This Calls** and **Impact of Changing This** fill the **Sharedgraph**
view of the panel, grouped by file. Selecting a result opens its file and line. When several
definitions share the name, you choose one.

## Call chain

**Show Call Chain** fills the **Call Chain** view of the explorer. Expand a function to ask for
the next step, switch between callers and callees with the button of the view, and select a line
to open its file. A function that is already above in the same chain is marked as a cycle and
does not expand.

## Graph and path

**Show Callers and Callees Graph**, also in the context menu of the call chain view, draws the
callers and callees of a function, up to two calls in each direction. A column holds at most
twelve functions and the next step is asked for at most eight of them; the text above the drawing
says what was left out.

![Drawing of the callers and callees of a function, with the same functions listed below](media/graph.png)

**Show Path Between Functions** asks for two functions, written as `name`, `Class.name` or
`name@file`, and draws the shortest path from the first to the second.

![Drawing of the path from one function to another through two others](media/path.png)

In both, selecting a function, with the mouse or with Tab and Enter, opens its definition. The
same functions are listed as text under the drawing. The page uses the colors of your theme and
loads nothing.

## Caller counts

With `sharedgraph.codeLens` on, the number of functions that call each function appears above it.
Callers in tests are not counted, as in **Who Calls This**.

- There is no number when it could belong to another definition: several definitions match, some
  call of that name could not be assigned, the answer is partial, or the definition is not in the
  graph. The line then reads **Callers**.
- Only the lines in sight are asked about, two at a time, and the answers are kept until the
  commit, the graph or a saved file changes.
- Each one is a question to `sharedgraph`, which counts it in `sharedgraph stats`. In one
  measurement a question took about half a second on a graph of 2,300 nodes and one second on a
  graph of 15,000. That is why the setting is off by default.

## Graph state

The status bar says whether the graph is up to date, behind, missing, or whether the command was
not found. It is read again when the branch or the commit of `HEAD` changes (through the built-in
Git extension), when you move to a file of another workspace folder and on request. It is not
polled. When the graph is behind `HEAD`, a notice says so once for each commit.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `sharedgraph.path` | empty | Absolute path of the command. Empty finds it on `PATH`. A workspace cannot set it |
| `sharedgraph.deep` | `false` | Follow calls further than one step in Who Calls This and What This Calls |
| `sharedgraph.codeLens` | `false` | Show the number of callers above each function |
| `sharedgraph.notifyBehind` | `true` | Say once for each commit of `HEAD` that the graph is behind it |

## Languages

The extension is in English and Spanish. Messages written by the `sharedgraph` command itself are
shown as the command writes them.

## Limits

- The answers are those of the command: a call it cannot assign to one definition is not followed
  in the call chain, the graph or the path, and is only counted.
- A list shows at most 200 results, and says how many were left out.
- Caller counts are shown for the functions and methods that the language support of the editor
  reports, up to 200 in a file. Constructors have none.
- A function written as an arrow function or a function expression assigned to a variable has no
  caller count in TypeScript. Use **Who Calls This** or **Show Call Chain** on its name.
- Results only open files inside the folders of the workspace.
- In a workspace with several folders, the folder of the active file is the one asked about, by
  the status bar and by the path.
- The extension is disabled in untrusted and virtual workspaces.

## Privacy

The extension has no telemetry and sends nothing over the network by itself. It runs the local
`sharedgraph` command with read-only commands (`--version`, `status`, `callers`, `calls`,
`impact` and `path`). That command may contact the Git store of your project to read or fetch a
graph, as it does when you run it in a terminal, and it keeps a count of the questions on your
computer. The only thing the extension stores is the last commits it has told you the graph was
behind.

## License

[Apache-2.0](LICENSE)
