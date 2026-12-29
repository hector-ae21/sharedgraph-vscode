import * as vscode from 'vscode';

/**
 * The folder of the workspace the extension is about: the one of the active
 * file, or the first one.
 *
 * @returns The folder, or `undefined` when no folder on disk is open.
 */
export function activeFolder(): vscode.WorkspaceFolder | undefined {
  const uri = vscode.window.activeTextEditor?.document.uri;
  const own = uri ? vscode.workspace.getWorkspaceFolder(uri) : undefined;
  return [own, ...(vscode.workspace.workspaceFolders ?? [])].find(
    (folder) => folder?.uri.scheme === 'file',
  );
}
