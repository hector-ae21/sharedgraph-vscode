# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.0] - 2026-12-30

### Added

- A folder that holds several repositories works: the project asked about is the repository of the
  active file, by the status bar, the commands, the caller counts and the terminal.
- The status bar item ends with the name of the repository when it is not the open folder.

## [1.1.0] - 2026-12-30

### Added

- **Sharedgraph: Get Started**, a walkthrough from a fresh installation to the first answer.
- Buttons in the views, the state dialog and the failure notices that write the command to
  install, pull or build in a terminal, without running it.
- Animated examples of each command in the documentation.

### Changed

- Every command, and the call chain view, starts with `Sharedgraph:`, so that the context menu says
  where each entry comes from. Several commands have clearer names.
- The status bar item starts with `Sharedgraph`.
- The documentation is reorganised around what you need, the first steps and what can go wrong.

## [1.0.1] - 2026-12-29

### Changed

- The documentation moved to <https://docs.harrechea.dev/sharedgraph/>, in English and Spanish. The
  links of the package point there.

## [1.0.0] - 2026-12-29

### Added

- Documentation of the features, settings, limits and privacy, with screenshots.

### Changed

- Code outside every function is named in the language of the editor.

## [0.3.0] - 2026-12-29

### Added

- **Show Callers and Callees Graph**: a drawing of the functions around one, up to two calls in
  each direction, that states what it leaves out and lists the same as text.
- **Show Path Between Functions**: the shortest chain of calls from one function to another.

## [0.2.0] - 2026-12-29

### Added

- A **Call Chain** view in the explorer: a tree of callers or callees that is asked one step at a
  time, with cycles marked.
- The number of callers above each function, with the setting `sharedgraph.codeLens` (off by
  default). There is no number when it could belong to another definition.
- A notice, once for each commit, when the graph is behind `HEAD`, with the setting
  `sharedgraph.notifyBehind`.

## [0.1.0] - 2026-12-29

First version.

### Added

- A status bar item with the state of the graph of the open repository.
- **Who Calls This**, **What This Calls** and **Impact of Changing This** for the symbol under
  the cursor, with the results grouped by file in a view of the panel.
- The settings `sharedgraph.path` and `sharedgraph.deep`.
- English and Spanish.
