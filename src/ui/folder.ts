import { existsSync } from 'node:fs';
import { dirname, join, parse, relative } from 'node:path';
import * as vscode from 'vscode';
import { repositoryWithin } from '../cli/paths.js';
import type { Place } from '../types';
import { openRepositories } from './git.js';

let last: Place | undefined;

/**
 * Where to ask about a file: the closest repository that holds it, looked for up
 * to its folder of the workspace, or that folder when there is none.
 *
 * @param uri - The file.
 * @returns The place, or `undefined` when it is not a file on disk of the workspace.
 */
export function placeOf(uri: vscode.Uri): Place | undefined {
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (uri.scheme !== 'file' || folder?.uri.scheme !== 'file') return undefined;
  const top = folder.uri.fsPath;
  return { folder, cwd: repositoryWithin(dirname(uri.fsPath), top) ?? top };
}

/**
 * Where to ask: the place of the active file. Without one, the last repository an
 * active file was in while its folder is open; failing that, the first folder of
 * the workspace, or the only repository the Git extension has open inside it when
 * the folder is not in a repository itself.
 *
 * @returns The place, or `undefined` when no folder on disk is open.
 */
export function activePlace(): Place | undefined {
  const uri = vscode.window.activeTextEditor?.document.uri;
  const own = uri && placeOf(uri);
  if (own) {
    if (inRepository(own.cwd)) last = own;
    return own;
  }
  const folders = (vscode.workspace.workspaceFolders ?? []).filter(
    (folder) => folder.uri.scheme === 'file',
  );
  if (last && existsSync(last.cwd)) {
    const { folder, cwd } = last;
    if (folders.some((open) => open.uri.fsPath === folder.uri.fsPath)) return { folder, cwd };
  }
  const [folder] = folders;
  if (!folder) return undefined;
  return { folder, cwd: onlyRepository(folder.uri.fsPath) ?? folder.uri.fsPath };
}

function inRepository(directory: string): boolean {
  return repositoryWithin(directory, parse(directory).root) !== null;
}

function onlyRepository(top: string): string | null {
  if (inRepository(top)) return null;
  const inside = openRepositories()
    .map((root) => join(top, relative(top, root)))
    .filter((root) => repositoryWithin(root, top) === root);
  return inside.length === 1 ? (inside[0] ?? null) : null;
}
