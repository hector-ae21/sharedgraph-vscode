import * as vscode from 'vscode';
import type { Client } from '../cli/client.js';
import { CommandFailure } from '../cli/failure.js';
import { fileInside, projectRoot } from '../cli/paths.js';
import { groupByFile, symbolLabel } from '../cli/results.js';
import { isSymbol } from '../cli/symbol.js';
import type { QueryAnswer, QueryKind } from '../types';
import { showFailure } from './messages.js';
import type { ResultsTree } from './tree.js';

/** The queries about the symbol under the cursor and their results view. */
export class Queries {
  private root: string | undefined;

  constructor(
    private readonly client: Client,
    private readonly tree: ResultsTree,
    private readonly view: vscode.TreeView<unknown>,
  ) {}

  /**
   * Asks about the symbol under the cursor and shows the answer.
   *
   * @param kind - The query.
   */
  async ask(kind: QueryKind): Promise<void> {
    const asked = symbolAtCursor();
    if (!asked) return;
    const { folder, symbol } = asked;
    const deep = vscode.workspace.getConfiguration('sharedgraph', folder.uri).get('deep') === true;
    const cwd = folder.uri.fsPath;
    try {
      const answer = await withProgress(symbol, (signal) =>
        this.client.query(kind, cwd, symbol, deep, signal),
      );
      if (!answer.found) {
        tellNotFound(symbol);
        return;
      }
      const target = await pickTarget(answer);
      if (target === undefined) return;
      this.root = await projectRoot(cwd);
      this.tree.show(groupByFile(answer, target));
      this.view.title = `${title(kind)}: ${symbol}`;
      this.view.message = summary(answer, this.tree.files().length);
      await vscode.commands.executeCommand('sharedgraph.results.focus');
    } catch (error) {
      if (!(error instanceof CommandFailure)) throw error;
      showFailure(error.kind, error.message, error.detail);
    }
  }

  /**
   * Opens a result, only when its file is inside the workspace.
   *
   * @param file - Path relative to the project root.
   * @param line - Line, starting at 1.
   * @param root - Root of the project, by default that of the results view.
   */
  async open(file: string, line: number, root: string | undefined = this.root): Promise<void> {
    await openLocation(root, file, line);
  }
}

/**
 * Opens a place of the project, only when its file is inside the workspace.
 *
 * @param root - Root of the project.
 * @param file - Path relative to the root.
 * @param line - Line, starting at 1.
 * @param column - Where to open it, by default the active group.
 */
export async function openLocation(
  root: string | undefined,
  file: string,
  line: number,
  column?: vscode.ViewColumn,
): Promise<void> {
  const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
  const path = root ? await fileInside(root, file, folders) : null;
  if (!path) {
    void vscode.window.showWarningMessage(
      vscode.l10n.t('{0} is not a file of this workspace.', file),
    );
    return;
  }
  const position = new vscode.Position(Math.max(line - 1, 0), 0);
  await vscode.window.showTextDocument(vscode.Uri.file(path), {
    selection: new vscode.Range(position, position),
    ...(column ? { viewColumn: column } : {}),
  });
}

/**
 * The symbol under the cursor of a file of the workspace. Says why when there is none.
 *
 * @returns The symbol and the folder of its file.
 */
export function symbolAtCursor(): { symbol: string; folder: vscode.WorkspaceFolder } | undefined {
  const editor = vscode.window.activeTextEditor;
  const folder = editor && vscode.workspace.getWorkspaceFolder(editor.document.uri);
  if (!editor || folder?.uri.scheme !== 'file') {
    void vscode.window.showInformationMessage(
      vscode.l10n.t('Open a file of the workspace and place the cursor on a symbol.'),
    );
    return undefined;
  }
  const range = editor.document.getWordRangeAtPosition(editor.selection.active);
  const symbol = range ? editor.document.getText(range) : '';
  if (!isSymbol(symbol)) {
    void vscode.window.showInformationMessage(vscode.l10n.t('There is no symbol at the cursor.'));
    return undefined;
  }
  return { symbol, folder };
}

/**
 * Runs a question with a notification that can cancel it.
 *
 * @param symbol - What is asked about.
 * @param task - The question.
 * @returns Its answer.
 */
export function withProgress<T>(
  symbol: string,
  task: (signal: AbortSignal) => Promise<T>,
): Thenable<T> {
  return vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: vscode.l10n.t('Sharedgraph: asking about {0}', symbol),
      cancellable: true,
    },
    async (_progress, token) => {
      const running = new AbortController();
      token.onCancellationRequested(() => running.abort());
      return task(running.signal);
    },
  );
}

/**
 * Says that a symbol has no definition in the graph.
 *
 * @param symbol - The symbol.
 */
export function tellNotFound(symbol: string): void {
  void vscode.window.showInformationMessage(
    vscode.l10n.t(
      '{0} is not in the graph. It may be newer than the graph; search the files instead.',
      symbol,
    ),
  );
}

/**
 * Which definition is meant when several match.
 *
 * @param answer - The answer.
 * @returns Its index, `null` when there is nothing to choose, or `undefined`
 * when the person dismissed the list.
 */
export async function pickTarget(answer: QueryAnswer): Promise<number | null | undefined> {
  if (answer.targets.length < 2) return null;
  const chosen = await vscode.window.showQuickPick(
    answer.targets.map((target, index) => ({
      label: symbolLabel(target),
      description: `${target.file}:${target.line}`,
      index,
    })),
    {
      title: vscode.l10n.t('Several definitions match'),
      placeHolder: answer.omittedTargets
        ? vscode.l10n.t('{0} more definitions are not listed', answer.omittedTargets)
        : vscode.l10n.t('Choose a definition'),
    },
  );
  return chosen?.index;
}

function title(kind: QueryKind): string {
  if (kind === 'callers') return vscode.l10n.t('Who calls');
  if (kind === 'calls') return vscode.l10n.t('What is called by');
  return vscode.l10n.t('Impact of changing');
}

function summary(answer: QueryAnswer, files: number): string {
  const { commit, behind } = answer.graph;
  const short = commit.slice(0, 10);
  const lines = [
    behind === null
      ? vscode.l10n.t('Graph {0}, whose commit is not in this clone.', short)
      : vscode.l10n.t('Graph {0}, commits behind: {1}.', short, behind),
  ];
  if (!files) lines.push(vscode.l10n.t('No results.'));
  if (answer.omittedResults) {
    lines.push(vscode.l10n.t('Results left out: {0}.', answer.omittedResults));
  }
  if (answer.truncated) {
    lines.push(vscode.l10n.t('The search stopped at its bound; the answer is partial.'));
  }
  return lines.join(' ');
}
