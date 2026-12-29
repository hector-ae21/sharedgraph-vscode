import * as vscode from 'vscode';
import type { GitExtension, GitRepository } from '../types';

/**
 * Calls back when the branch or the commit of `HEAD` of an open repository
 * changes, as the built-in Git extension reports it. Nothing is polled, and
 * nothing is watched when that extension is disabled.
 *
 * @param changed - What to do.
 * @param subscriptions - Where to leave the listeners.
 */
export async function watchHead(
  changed: () => void,
  subscriptions: vscode.Disposable[],
): Promise<void> {
  const extension = vscode.extensions.getExtension<GitExtension>('vscode.git');
  if (!extension) return;
  const exported = await extension.activate();
  const api = exported.getAPI(1);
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
  subscriptions.push(api.onDidOpenRepository(follow));
}
