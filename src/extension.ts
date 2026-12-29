import * as vscode from 'vscode';
import { Client } from './cli/client.js';
import type { ExtensionApi, QueryKind } from './types';
import { watchHead } from './ui/git.js';
import { Queries } from './ui/query.js';
import { StatusBar } from './ui/status.js';
import { ResultsTree } from './ui/tree.js';

const QUERIES: QueryKind[] = ['callers', 'calls', 'impact'];

/**
 * Starts the extension.
 *
 * @param context - Where to leave what has to be disposed.
 * @returns What can be read of the extension.
 */
export function activate(context: vscode.ExtensionContext): ExtensionApi {
  const client = new Client(
    () => vscode.workspace.getConfiguration('sharedgraph').get<string>('path') ?? '',
  );
  const status = new StatusBar(client);
  const tree = new ResultsTree();
  const view = vscode.window.createTreeView('sharedgraph.results', { treeDataProvider: tree });
  const queries = new Queries(client, tree, view);
  const refresh = (): void => void status.refresh();

  context.subscriptions.push(
    status,
    view,
    ...QUERIES.map((kind) =>
      vscode.commands.registerCommand(`sharedgraph.${kind}`, () => queries.ask(kind)),
    ),
    vscode.commands.registerCommand('sharedgraph.openResult', (file: string, line: number) =>
      queries.open(file, line),
    ),
    vscode.commands.registerCommand('sharedgraph.refresh', () => status.refresh()),
    vscode.commands.registerCommand('sharedgraph.showStatus', () => status.show()),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) void status.followFolder();
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(refresh),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('sharedgraph.path')) refresh();
    }),
  );
  void watchHead(refresh, context.subscriptions);
  refresh();

  return { status: () => status.current(), results: () => tree.files() };
}
