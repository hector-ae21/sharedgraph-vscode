import assert from 'node:assert/strict';
import { basename, join } from 'node:path';
import * as vscode from 'vscode';
import type { ChainNode, ExtensionApi } from '../../src/types';

/** The tests that run inside the editor. */
export async function run(): Promise<void> {
  const extension = vscode.extensions.getExtension<ExtensionApi>('hector-ae21.sharedgraph-vscode');
  assert.ok(extension, 'the extension is installed');
  const api = await extension.activate();

  const commands = await vscode.commands.getCommands(true);
  for (const name of [
    'callers',
    'calls',
    'impact',
    'refresh',
    'showStatus',
    'showChain',
    'showNeighbourhood',
    'showPath',
    'getStarted',
    'installCommand',
    'pullGraph',
    'buildGraph',
    'openInstallationPage',
  ]) {
    assert.ok(commands.includes(`sharedgraph.${name}`), name);
  }

  await vscode.commands.executeCommand('sharedgraph.refresh');
  const state = api.status();
  assert.equal(state?.kind, 'behind', JSON.stringify(state));
  assert.equal(api.setup(), 'ready');

  await start();

  const folder = vscode.workspace.workspaceFolders?.[0];
  assert.ok(folder);
  const file = vscode.Uri.file(join(folder.uri.fsPath, 'src', 'app.ts'));
  const editor = await vscode.window.showTextDocument(file);
  const onGreet = new vscode.Position(0, 10);
  editor.selection = new vscode.Selection(onGreet, onGreet);

  for (const name of ['callers', 'calls', 'impact']) {
    await vscode.commands.executeCommand(`sharedgraph.${name}`);
    assert.equal(api.results()[0]?.file, 'src/app.ts', name);
  }

  await vscode.commands.executeCommand('sharedgraph.openResult', 'src/app.ts', 3);
  assert.equal(vscode.window.activeTextEditor?.selection.active.line, 2);

  await chain(api, file);
  await lenses(api, file);
  await drawings(api, file);
  await repositories(api, file);
  console.log('Integration tests passed.');
}

async function start(): Promise<void> {
  await vscode.commands.executeCommand('sharedgraph.getStarted');
  const before = vscode.window.terminals.length;
  await vscode.commands.executeCommand('sharedgraph.buildGraph');
  assert.equal(vscode.window.terminals.length, before + 1);
  const terminal = vscode.window.terminals.find((found) => found.name === 'Sharedgraph');
  assert.ok(terminal, 'the terminal is open');
  terminal.dispose();
}

async function chain(api: ExtensionApi, file: vscode.Uri): Promise<void> {
  const editor = await vscode.window.showTextDocument(file);
  const onGreet = new vscode.Position(0, 10);
  editor.selection = new vscode.Selection(onGreet, onGreet);
  await vscode.commands.executeCommand('sharedgraph.showChain');

  const [start] = await api.chain();
  assert.equal(label(start), 'greet');
  const [caller] = await api.chain(start);
  assert.equal(label(caller), 'main');
  const [again] = await api.chain(caller);
  assert.ok(again?.kind === 'function' && again.cycle, 'the cycle is marked');
  assert.deepEqual(await api.chain(again), []);

  await vscode.commands.executeCommand('sharedgraph.chainCalls');
  const [turned] = await api.chain();
  const [callee] = await api.chain(turned);
  assert.ok(callee?.kind === 'function');
  assert.equal(callee.open.line, 2);
  await vscode.commands.executeCommand('sharedgraph.chainCallers');
}

async function lenses(api: ExtensionApi, file: vscode.Uri): Promise<void> {
  const settings = vscode.workspace.getConfiguration('sharedgraph');
  await settings.update('codeLens', true, vscode.ConfigurationTarget.Global);
  let titles: (string | undefined)[] = [];
  for (let tries = 0; tries < 120 && titles.length < 2; tries++) {
    const found = await vscode.commands.executeCommand<vscode.CodeLens[]>(
      'vscode.executeCodeLensProvider',
      file,
      10,
    );
    titles = found.map((lens) => lens.command?.title);
    if (titles.length < 2) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.deepEqual(titles, ['1 caller', '1 caller']);

  const [first] = await vscode.commands.executeCommand<vscode.CodeLens[]>(
    'vscode.executeCodeLensProvider',
    file,
    10,
  );
  assert.ok(first?.command);
  await vscode.commands.executeCommand(first.command.command, ...(first.command.arguments ?? []));
  const [start] = await api.chain();
  assert.equal(label(start), 'greet', 'the lens starts the chain at its function');
  await settings.update('codeLens', false, vscode.ConfigurationTarget.Global);
}

async function drawings(api: ExtensionApi, file: vscode.Uri): Promise<void> {
  const editor = await vscode.window.showTextDocument(file);
  const onGreet = new vscode.Position(0, 10);
  editor.selection = new vscode.Selection(onGreet, onGreet);

  await vscode.commands.executeCommand('sharedgraph.showNeighbourhood');
  const around = api.map();
  assert.ok(around, 'the drawing is open');
  assert.equal(around.nodes[0]?.label, 'greet');
  assert.ok(around.nodes[0]?.centre);
  assert.deepEqual(
    around.nodes.map((node) => node.label),
    ['greet', 'main'],
  );

  await vscode.commands.executeCommand('sharedgraph.showPath', 'main', 'greet');
  const path = api.map();
  assert.deepEqual(
    path?.nodes.map((node) => [node.label, node.level]),
    [
      ['main', 0],
      ['greet', 1],
    ],
  );
  await api.openMapNode(1);
  assert.equal(vscode.window.activeTextEditor?.selection.active.line, 0);
  assert.equal(vscode.window.activeTextEditor?.document.uri.fsPath, file.fsPath);

  await vscode.commands.executeCommand('sharedgraph.showPath', 'main', 'absent');
  assert.deepEqual(api.map()?.nodes, []);
}

async function repositories(api: ExtensionApi, file: vscode.Uri): Promise<void> {
  const nested = vscode.Uri.joinPath(file, '..', '..', 'nested', 'other.ts');
  await vscode.window.showTextDocument(nested);
  await asked(api, 'nested');

  await vscode.commands.executeCommand('sharedgraph.buildGraph');
  const terminal = vscode.window.terminals.find((found) => found.name === 'Sharedgraph');
  assert.ok(terminal, 'the terminal is open');
  const { cwd } = terminal.creationOptions as vscode.TerminalOptions;
  assert.equal(basename(String(cwd)), 'nested');
  terminal.dispose();

  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  await vscode.commands.executeCommand('sharedgraph.refresh');
  await asked(api, 'nested');

  await vscode.window.showTextDocument(file);
  await asked(api, 'workspace');
}

async function asked(api: ExtensionApi, repository: string): Promise<void> {
  let project: string | undefined;
  for (let tries = 0; tries < 60; tries++) {
    const state = api.status();
    project = state && state.kind !== 'failed' ? state.answer.project : undefined;
    if (project === `github.com/example/${repository}`) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.equal(project, `github.com/example/${repository}`);
}

function label(node: ChainNode | undefined): string | undefined {
  return node?.kind === 'function' ? node.symbol.name : node?.text;
}
