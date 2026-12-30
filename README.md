# Sharedgraph for Visual Studio Code

See who calls a function and what a change affects, from the code graph of your repository, without
leaving the editor.

![Right click on a function, choose Sharedgraph: Who Calls This Function, and open a result](media/who-calls.gif)

The answers come from the [`sharedgraph`](https://github.com/hector-ae21/ai_sharedgraph) command
installed on your computer. A **graph** is a map of who calls whom in your repository: the command
makes it once and the extension reads it. Full documentation:
<https://docs.harrechea.dev/sharedgraph/guides/vs-code/>.

## What you need

| What | Why | How to check it |
| --- | --- | --- |
| VS Code 1.105 or newer | Runs the extension | `code --version` |
| The `sharedgraph` command, 1.0.0 or newer | Answers every question | `sharedgraph --version` |
| Git 2.38 or later | The command reads your project with it | `git --version` |
| Node.js 24 or later, only if you install with npm | Runs the npm package. [Other installations](https://docs.harrechea.dev/sharedgraph/getting-started/installation/) bring their own | `node --version` |
| A Git repository with a commit and an `origin` remote | Sharedgraph names the project by that remote | `git remote get-url origin` |
| A graph of that repository | What is asked | `sharedgraph status` |
| The engine graphify 0.9.134 or a later 0.9 release, **only to build** | Makes the graph from the sources | `graphify --version` |

Reading a graph your team shares needs no engine: only Git access to the store, the repository
that holds the graphs.

## Start in five steps

Run **Sharedgraph: Get Started** from the command palette to follow these steps inside VS Code. The
views of the extension also say what is missing and offer the button for it. A button that needs a
terminal writes the command there and does not run it: you press Enter.

![The Get Started page and the Build the Graph button, which writes sharedgraph build in a terminal](media/get-started.gif)

1. **Install the extension.** Search for `Sharedgraph` in the Extensions view, or run:

    ```console
    code --install-extension hector-ae21.sharedgraph-vscode
    ```

    You see the Get Started page and a `Sharedgraph` item in the status bar.

2. **Install the command.**

    ```console
    npm install --global sharedgraph
    sharedgraph --version
    ```

    The second line prints the version. If VS Code was open, restart it so that it sees a new
    `PATH`.

3. **Open your repository** in VS Code, or a folder that holds several and then a file of the one
   you want to ask about. It needs at least one commit and an `origin` remote.

4. **Get its graph.** If your team already shares one:

    ```console
    sharedgraph pull
    ```

    You see `Fetched the graph of <commit>`. To build it on your computer instead, install the
    engine once, with `uv` or with `pipx`, and build:

    ```console
    uv tool install graphifyy==0.9.134
    pipx install graphifyy==0.9.134
    sharedgraph build
    ```

    Run only one of the first two lines. You see `Built the graph of <commit>: 15 nodes, 33 edges`
    with the figures of your project. A note that no store was found is expected when your team
    has none. The status bar then says `Sharedgraph: up to date`; if it does not, run
    **Sharedgraph: Refresh Graph State**.

5. **Ask.** Put the cursor on the name of a function, right click and choose
    **Sharedgraph: Who Calls This Function**. The **Sharedgraph** view of the panel lists the
    callers, and selecting one opens its line.

## What each command does

Every command starts with `Sharedgraph:`, in the context menu of the editor and in the command
palette.

### Who calls this function?

**Sharedgraph: Who Calls This Function** lists the places that call it, as in the first picture.

### What does it call?

**Sharedgraph: What This Function Calls** lists the functions it calls, in the same view.

### What could I break by changing it?

**Sharedgraph: What a Change Here Affects** lists its callers by distance, with those in tests
marked.

![The callers of a function at every distance, ending with the one in a test](media/impact.gif)

The three lists are grouped by file. Selecting a result opens its file and line. When several
definitions share the name, you choose one.

### How did we get here?

**Sharedgraph: Show Call Chain** fills the **Sharedgraph: Call Chain** view of the explorer. Expand
a function to ask for the next step, switch between callers and callees with the button of the
view, and select a line to open its file. A function that is already above in the same chain is
marked as a cycle and does not expand.

![The call chain view expanded step by step from a function to the start of the program](media/call-chain.gif)

### What surrounds this function?

**Sharedgraph: Draw Callers and Callees**, also in the context menu of the call chain view, draws
them up to two calls in each direction. A column holds at most twelve functions and the next step
is asked for at most eight of them; the text above the drawing says what was left out.

![A drawing of callers and callees, and a click on one that opens its definition](media/graph.gif)

### How does one function reach another?

**Sharedgraph: Find Path Between Two Functions** asks for two functions, written as `name`,
`Class.name` or `name@file`, and draws the shortest path from the first to the second.

![The path from main to another function through three others](media/path.gif)

In both drawings, selecting a function, with the mouse or with Tab and Enter, opens its definition.
The same functions are listed as text under the drawing. The page uses the colors of your theme and
loads nothing.

### Is the graph current?

The status bar says so. **Sharedgraph: Show Graph State**, or a click on the item, shows the
details and the buttons that apply. **Sharedgraph: Refresh Graph State** reads it again. When the
repository is not the open folder itself, the item ends with its name, such as
`Sharedgraph: up to date (octoform)`.

## How to read the results

- **Tests.** A caller in a test is marked `test` in **What a Change Here Affects**. The other lists
  leave tests out, as the command does.
- **Calls not assigned.** A call that the command cannot assign to one definition is listed as
  `unresolved call to <name>`, or counted as a note in the chain and in the drawings. It is never
  followed. Search the files for it.
- **Behind.** A graph describes one commit. The message above a list says how many commits `HEAD`
  is past it. Functions written after it are not there.
- **Not in the graph.** The name may be newer than the graph; search the files instead.

## Keep the graph up to date

After new commits, run `sharedgraph pull` to download a newer published graph, or
`sharedgraph build` to build one. To share the one you build, run `sharedgraph publish`, or let a
scheduled job do it: see
[Keep graphs up to date](https://docs.harrechea.dev/sharedgraph/guides/keep-graphs-up-to-date/).

The status bar reads the state again when the branch or the commit of `HEAD` changes (through the
built-in Git extension), when you move to a file of another repository, when a command ends
in a terminal the extension opened, and on request. While something is still missing, it also reads
it when you return to the window. It is not polled. When the graph is behind `HEAD`, a notice says
so once for each commit.

## Caller counts

With `sharedgraph.codeLens` on, the number of functions that call each function appears above it.
Callers in tests are not counted, as in **Who Calls This Function**.

- There is no number when it could belong to another definition: several definitions match, some
  call of that name could not be assigned, the answer is partial, or the definition is not in the
  graph. The line then reads **Callers**.
- Only the lines in sight are asked about, two at a time, and the answers are kept until the
  commit, the graph or a saved file changes.
- Each one is a question to `sharedgraph`, which counts it in `sharedgraph stats`. In one
  measurement a question took about half a second on a graph of 2,300 nodes and one second on a
  graph of 15,000. That is why the setting is off by default.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `sharedgraph.path` | empty | Absolute path of the command. Empty finds it on `PATH`. A workspace cannot set it |
| `sharedgraph.deep` | `false` | Follow calls further than one step in Who Calls This Function and What This Function Calls |
| `sharedgraph.codeLens` | `false` | Show the number of callers above each function |
| `sharedgraph.notifyBehind` | `true` | Say once for each commit of `HEAD` that the graph is behind it |

## If something does not work

| What you see | Fix |
| --- | --- |
| `Sharedgraph: set up`, or that the command was not found | Install the command (step 2) and restart VS Code, or set `sharedgraph.path` |
| `Sharedgraph: set up` with the command installed | Open a file of the repository you want to ask about. It needs a commit and an `origin` remote |
| `Sharedgraph: command too old` | Run `npm install --global sharedgraph`, or update the way you installed it |
| `Sharedgraph: no graph` | `sharedgraph pull`, or `sharedgraph build` |
| `sharedgraph build` says the engine was not found | Install graphify (step 4), or set `engines.graphify` in [`config.yml`](https://docs.harrechea.dev/sharedgraph/reference/configuration/) |
| `Sharedgraph: 3 commits behind` | Pull or build again |
| `Sharedgraph: failed` | Click the item to read why. `sharedgraph doctor` checks the whole installation |
| No results, or a name that is not in the graph | Check the state of the graph. The function may be newer than the graph, or its calls not assigned |
| No Sharedgraph entry in the context menu | It appears for files on disk. The extension is disabled in untrusted and virtual workspaces. In a remote window, install it on the remote side |

## Limits

- The answers are those of the command: a call it cannot assign to one definition is not followed
  in the call chain, the graph or the path, and is only counted.
- A list shows at most 200 results, and says how many were left out.
- Caller counts are shown for the functions and methods that the language support of the editor
  reports, up to 200 in a file. Constructors have none.
- A function written as an arrow function or a function expression assigned to a variable has no
  caller count in TypeScript. Use **Who Calls This Function** or **Show Call Chain** on its name.
- Results only open files inside the folders of the workspace.
- The project asked about is the Git repository that holds the active file, looked for up to the
  folder of the workspace. Without an active file it is the last one. Terminals open there.
- The extension is disabled in untrusted and virtual workspaces.

## Languages

The extension is in English and Spanish. Messages written by the `sharedgraph` command itself are
shown as the command writes them.

## Privacy

The extension has no telemetry and sends nothing over the network by itself. By itself it runs the
local `sharedgraph` command only with read-only commands (`--version`, `status`, `callers`,
`calls`, `impact` and `path`). That command may contact the Git store of your project to read or
fetch a graph, as it does when you run it in a terminal, and it keeps a count of the questions on
your computer. The buttons that install, pull or build open a terminal with the command written,
and the extension never runs it. The only thing the extension stores is the last commits it has
told you the graph was behind.

## License

[Apache-2.0](LICENSE)
