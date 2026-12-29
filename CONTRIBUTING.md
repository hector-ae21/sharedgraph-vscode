# Contributing

Thanks for taking the time to contribute.

## The one rule about the code

The extension does not repeat the engine: it asks the installed `sharedgraph` command with
read-only commands and `--json`.

## Setting up

You need Node.js 24 or newer.

```bash
git clone https://github.com/hector-ae21/sharedgraph-vscode.git
cd sharedgraph-vscode
npm ci --ignore-scripts
npm run verify             # format, lint, types, unit tests and build
npm run test:integration   # tests inside a downloaded VS Code
npm run package            # the .vsix
```

The integration tests download VS Code into `.vscode-test/` and use temporary user data and
extension folders, so your own profile is not touched. On Linux without a display, run them
with `xvfb-run -a`. Unit and integration tests use a fake `sharedgraph` command.

## Code

- The only comments are TSDoc on declarations, saying what the caller can rely on.
- Shared types live in `src/types/`.
- Programs are started with an argument list, never through a shell.
- `src/cli/` does not import `vscode`; `src/ui/` holds what does.
- Every text a person reads goes through `package.nls.json` or `vscode.l10n.t`, with its Spanish
  translation.

## Making a change

1. Branch as `type/short-description`: `feat/`, `fix/`, `docs/`, `refactor/`, `test/`,
   `chore/` or `ci/`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org).
3. Add or update tests and documentation in the same pull request.
4. Update [CHANGELOG.md](CHANGELOG.md) under `[Unreleased]` if a user can see the change.
5. Open the pull request against `main`.

## Releasing

1. Move the changelog entries under `## [x.y.z] - date`, matching the version of
   `package.json`, and merge.
2. Push the tag `vx.y.z` on that commit.
3. Run the `Release` workflow on the tag: `gh workflow run release.yml --ref vx.y.z`.

It creates the GitHub Release with the `.vsix`. Each registry is published only when its
repository variable is `true`:

| Variable | What it needs |
| --- | --- |
| `MARKETPLACE_READY` | The publisher `hector-ae21` on the Visual Studio Marketplace, with a [Trusted Publishing](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) policy for owner `hector-ae21`, repository `sharedgraph-vscode`, workflow `release.yml` and environment `marketplace` |
| `OPEN_VSX_READY` | A token in the secret `OVSX_TOKEN` of the environment `open-vsx`, of an account that may publish in the namespace `hector-ae21` |

Before publishing to Open VSX, the workflow creates the namespace `hector-ae21` when it does not
exist. Only the answer that it already exists is accepted as not being a failure.

## Security

See [SECURITY.md](.github/SECURITY.md). Please do not open a public issue for a vulnerability.
