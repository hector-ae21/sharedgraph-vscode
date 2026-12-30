import * as vscode from 'vscode';
import type { GitApi, GitExtension, GitRepository } from '../types';

let api: GitApi | undefined;

/**
 * The repositories the built-in Git extension has open.
 *
 * @returns Their roots, none while that extension is not available.
 */
export function openRepositories(): string[] {
  return api?.repositories.map((repository) => repository.rootUri.fsPath) ?? [];
}

/**
 * Calls back when the branch or the commit of `HEAD` of an open repository
 * changes, as the built-in Git extension reports it. Nothing is polled, and
 * nothing is watched when that extension is disabled.
 *
 * @param changed - What to do.
 * @param opened - Called when the open repositories become known or grow.
 * @param subscriptions - Where to leave the listeners.
 */
export async function watchHead(
  changed: () => void,
  opened: () => void,
  subscriptions: vscode.Disposable[],
): Promise<void> {
  const extension = vscode.extensions.getExtension<GitExtension>('vscode.git');
  if (!extension) return;
  const exported = await extension.activate();
  api = exported.getAPI(1);
  const follow = (repository: GitRepository): void => {
    const head = (): string =>
      `${repository.state.HEAD?.name ?? ''}@${repository.state.HEAD?.commit ?? ''}`;
    let last = head();
    subscriptions.push(
      repository.state.onDidChange(() => {
        const now = head();
        if (now === last) return;
        last = now;
        changed();
      }),
    );
  };
  api.repositories.forEach(follow);
  subscriptions.push(
    api.onDidOpenRepository((repository) => {
      follow(repository);
      opened();
    }),
  );
  opened();
}
