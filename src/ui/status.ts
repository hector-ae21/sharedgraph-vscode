import * as vscode from 'vscode';
import type { Client } from '../cli/client.js';
import { failedState, stateOf } from '../cli/state.js';
import type { StatusState } from '../types';
import { activeFolder } from './folder.js';
import { describeFailure, installAction, needsInstallation, openInstallation } from './messages.js';

/** The status bar item with the state of the graph of the active folder. */
export class StatusBar implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  private state: StatusState | undefined;
  private folder: string | undefined;
  private running: AbortController | undefined;

  /**
   * @param client - Asks the command.
   * @param read - Called with each state that is read.
   */
  constructor(
    private readonly client: Client,
    private readonly read: (state: StatusState) => void = () => {},
  ) {
    this.item.command = 'sharedgraph.showStatus';
    this.item.name = 'Sharedgraph';
  }

  /** The last state that was read. */
  current(): StatusState | undefined {
    return this.state;
  }

  /** Reads the state again, stopping a reading that is under way. */
  async refresh(): Promise<void> {
    this.running?.abort();
    const running = new AbortController();
    this.running = running;
    const folder = activeFolder()?.uri.fsPath;
    this.folder = folder;
    if (!folder) {
      this.state = undefined;
      this.item.hide();
      return;
    }
    this.item.text = `$(sync~spin) Sharedgraph`;
    this.item.tooltip = vscode.l10n.t('Reading the state of the graph');
    this.item.show();
    let state: StatusState;
    try {
      state = stateOf(await this.client.status(folder, running.signal));
    } catch (error) {
      state = failedState(error);
    }
    if (running.signal.aborted) return;
    this.state = state;
    this.item.text = text(state);
    this.item.tooltip = details(state).join('\n');
    this.read(state);
  }

  /** Reads the state again only when the active file moved to another folder. */
  async followFolder(): Promise<void> {
    if (activeFolder()?.uri.fsPath !== this.folder) await this.refresh();
  }

  /** Shows the details of the state, with the actions that apply. */
  async show(): Promise<void> {
    if (!this.state) await this.refresh();
    const state = this.state;
    if (!state) {
      await vscode.window.showInformationMessage(
        vscode.l10n.t('Open a folder to see the state of its graph.'),
      );
      return;
    }
    const [title = '', ...rest] = details(state);
    const again = vscode.l10n.t('Refresh');
    const install =
      state.kind === 'failed' && needsInstallation(state.failure) ? [installAction()] : [];
    const chosen = await vscode.window.showInformationMessage(
      title,
      { modal: true, detail: rest.join('\n') },
      again,
      ...install,
    );
    if (chosen === again) await this.refresh();
    else if (chosen) await openInstallation();
  }

  dispose(): void {
    this.running?.abort();
    this.item.dispose();
  }
}

function text(state: StatusState): string {
  switch (state.kind) {
    case 'current':
      return `$(check) ${vscode.l10n.t('Graph up to date')}`;
    case 'behind': {
      const behind = state.answer.graph?.behind;
      return `$(history) ${
        behind ? vscode.l10n.t('Graph {0} behind', behind) : vscode.l10n.t('Graph outdated')
      }`;
    }
    case 'none':
      return `$(circle-slash) ${vscode.l10n.t('No graph')}`;
    case 'failed':
      if (state.failure === 'missing') {
        return `$(warning) ${vscode.l10n.t('Sharedgraph not found')}`;
      }
      if (state.failure === 'outdated') {
        return `$(warning) ${vscode.l10n.t('Sharedgraph too old')}`;
      }
      if (state.detail.code === 'graph.missing' || state.detail.code === 'project.unknown') {
        return `$(circle-slash) ${vscode.l10n.t('No graph')}`;
      }
      return `$(warning) ${vscode.l10n.t('Sharedgraph failed')}`;
  }
}

function details(state: StatusState): string[] {
  if (state.kind === 'failed') {
    return [describeFailure(state.failure, state.message, state.detail)];
  }
  const { project, head, graph, store } = state.answer;
  const lines = [text(state).replace(/^\$\([^)]*\) /, '')];
  lines.push(vscode.l10n.t('Project: {0}', project));
  lines.push(vscode.l10n.t('Checkout: {0}', head.slice(0, 10)));
  if (graph) {
    lines.push(vscode.l10n.t('Graph: {0} of branch {1}', graph.commit.slice(0, 10), graph.branch));
    lines.push(
      graph.behind === null
        ? vscode.l10n.t('The commit of the graph is not in this clone.')
        : vscode.l10n.t('Commits behind: {0}', graph.behind),
    );
    lines.push(vscode.l10n.t('Built: {0}', new Date(graph.builtAt).toLocaleString()));
    lines.push(vscode.l10n.t('Size: {0} nodes, {1} edges', graph.nodes, graph.edges));
  }
  lines.push(store ? vscode.l10n.t('Store: {0}', store) : vscode.l10n.t('Store: none found'));
  return lines;
}
