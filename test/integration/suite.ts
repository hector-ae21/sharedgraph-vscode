import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as vscode from 'vscode';
import type { ExtensionApi } from '../../src/types';

/** The tests that run inside the editor. */
export async function run(): Promise<void> {
  const extension = vscode.extensions.getExtension<ExtensionApi>('hector-ae21.sharedgraph-vscode');
  assert.ok(extension, 'the extension is installed');
  const api = await extension.activate();

  const commands = await vscode.commands.getCommands(true);
  for (const name of ['callers', 'calls', 'impact', 'refresh', 'showStatus']) {
    assert.ok(commands.includes(`sharedgraph.${name}`), name);
  }

  await vscode.commands.executeCommand('sharedgraph.refresh');
  const state = api.status();
  assert.equal(state?.kind, 'behind', JSON.stringify(state));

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
  console.log('Integration tests passed.');
}
