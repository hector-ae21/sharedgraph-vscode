import * as vscode from 'vscode';
import { remember } from '../cli/notified.js';
import type { StatusState } from '../types';

const KEY = 'sharedgraph.notified';

/**
 * Says once for each commit of `HEAD` that the graph is behind it, unless the
 * setting `sharedgraph.notifyBehind` is off. It does not wait for the person.
 *
 * @param state - The state that was read.
 * @param memory - Where the commits already told about are kept.
 */
export function noticeBehind(state: StatusState | undefined, memory: vscode.Memento): void {
  if (state?.kind !== 'behind') return;
  const settings = vscode.workspace.getConfiguration('sharedgraph');
  if (settings.get('notifyBehind') !== true) return;
  const { head, graph } = state.answer;
  const told = remember(memory.get<string[]>(KEY, []), head);
  if (!told) return;
  void memory.update(KEY, told);
  const details = vscode.l10n.t('Show Graph State');
  const silence = vscode.l10n.t("Don't Show Again");
  const behind = graph?.behind;
  const text = behind
    ? vscode.l10n.t('The graph is behind HEAD by {0} commits.', behind)
    : vscode.l10n.t('The graph is behind HEAD.');
  void vscode.window.showInformationMessage(text, details, silence).then(async (chosen) => {
    if (chosen === details) await vscode.commands.executeCommand('sharedgraph.showStatus');
    if (chosen === silence) {
      await settings.update('notifyBehind', false, vscode.ConfigurationTarget.Global);
    }
  });
}
