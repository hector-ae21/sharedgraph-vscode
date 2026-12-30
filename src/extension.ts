import * as vscode from 'vscode';
import { Client } from './cli/client.js';
import type {
  ChainNode,
  ExtensionApi,
  LensTarget,
  QueryKind,
  SetupState,
  StatusState,
} from './types';
import { ChainTree } from './ui/chain.js';
import { WalkthroughSteps } from './ui/done.js';
import { watchHead } from './ui/git.js';
import { CallerLenses } from './ui/lens.js';
import { setupOf } from './cli/state.js';
import { MapPanel } from './ui/map.js';
import { noticeBehind } from './ui/notice.js';
import { Queries } from './ui/query.js';
import { registerSetup } from './ui/setup.js';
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
  const graphs = new Map<string, string>();
  let setup: SetupState | undefined;
  const steps = new WalkthroughSteps();
  const status: StatusBar = new StatusBar(client, (state, cwd) => {
    setup = setupOf(state);
    void vscode.commands.executeCommand('setContext', 'sharedgraph.state', setup);
    steps.update(state && setup);
    noticeBehind(state, context.workspaceState);
    if (!cwd) return;
    const before = graphs.get(cwd);
    const now = graphKey(state);
    graphs.set(cwd, now);
    if (before === undefined || before === now) {
      lenses.redraw();
      return;
    }
    lenses.clear();
    chain.reload();
  });
  const lenses = new CallerLenses(client, (cwd) => {
    const kind = status.currentFor(cwd)?.kind;
    return kind === 'current' || kind === 'behind';
  });
  const chain = new ChainTree(client);
  const map = new MapPanel(client);
  const tree = new ResultsTree();
  const view = vscode.window.createTreeView('sharedgraph.results', { treeDataProvider: tree });
  const queries = new Queries(client, tree, view);
  const refresh = (): void => void status.refresh();

  context.subscriptions.push(
    status,
    view,
    lenses,
    chain,
    map,
    vscode.commands.registerCommand('sharedgraph.showNeighbourhood', (node?: ChainNode) =>
      map.around(node, chain.place()),
    ),
    vscode.commands.registerCommand('sharedgraph.showPath', (from?: unknown, to?: unknown) =>
      map.path(
        typeof from === 'string' ? from : undefined,
        typeof to === 'string' ? to : undefined,
      ),
    ),
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, lenses),
    vscode.commands.registerCommand('sharedgraph.showChain', () => chain.ask()),
    vscode.commands.registerCommand('sharedgraph.openChain', (target: LensTarget) =>
      chain.show(target.cwd, { ...target }),
    ),
    vscode.commands.registerCommand('sharedgraph.chainCallers', () => chain.turn('callers')),
    vscode.commands.registerCommand('sharedgraph.chainCalls', () => chain.turn('calls')),
    vscode.workspace.onDidSaveTextDocument(() => lenses.clear()),
    ...QUERIES.map((kind) =>
      vscode.commands.registerCommand(`sharedgraph.${kind}`, () => queries.ask(kind)),
    ),
    vscode.commands.registerCommand(
      'sharedgraph.openResult',
      (file: string, line: number, root?: string) => queries.open(file, line, root),
    ),
    vscode.commands.registerCommand('sharedgraph.refresh', () => status.refresh()),
    vscode.commands.registerCommand('sharedgraph.showStatus', () => status.show()),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) void status.followFolder();
    }),
    steps,
    ...registerSetup(context.extension.id, refresh, steps),
    vscode.window.onDidChangeWindowState((window) => {
      if (window.focused && setup && setup !== 'ready') refresh();
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(refresh),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('sharedgraph.path')) refresh();
      if (event.affectsConfiguration('sharedgraph.codeLens')) lenses.clear();
    }),
  );
  void watchHead(refresh, () => void status.followFolder(), context.subscriptions);
  refresh();

  return {
    status: () => status.current(),
    setup: () => setupOf(status.current()),
    results: () => tree.files(),
    chain: (node) => chain.getChildren(node),
    map: () => map.page(),
    openMapNode: (index) => map.open(index),
  };
}

function graphKey(state: StatusState | undefined): string {
  if (!state) return '';
  if (state.kind === 'failed') return state.kind;
  const { project, head, graph } = state.answer;
  return [project, head, graph?.commit].join('@');
}
