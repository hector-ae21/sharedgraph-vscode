import { basename } from 'node:path';
import * as vscode from 'vscode';
import type { Client } from '../cli/client.js';
import { failedState, setupOf, stateOf } from '../cli/state.js';
import type { Action, StatusState } from '../types';
import { activePlace } from './folder.js';
import { describeFailure, failureActions, graphActions } from './messages.js';

/** The status bar item with the state of the graph of the active repository. */
export class StatusBar implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  private state: StatusState | undefined;
  private cwd: string | undefined;
  private stateCwd: string | undefined;
  private running: AbortController | undefined;

  /**
   * @param client - Asks the command.
   * @param read - Called with each state that is read and the directory it is
   * about, or with `undefined` without a folder.
   */
  constructor(
    private readonly client: Client,
    private readonly read: (state: StatusState | undefined, cwd?: string) => void = () => {},
  ) {
    this.item.command = 'sharedgraph.showStatus';
    this.item.name = 'Sharedgraph';
  }

  /** The last state that was read. */
  current(): StatusState | undefined {
    return this.state;
  }

  /**
   * The last state that was read, only when it is about a directory.
   *
   * @param cwd - The directory.
   */
  currentFor(cwd: string): StatusState | undefined {
    return this.stateCwd === cwd ? this.state : undefined;
  }

  /** Reads the state again, stopping a reading that is under way. */
  async refresh(): Promise<void> {
    this.running?.abort();
    const running = new AbortController();
    this.running = running;
    const place = activePlace();
    const cwd = place?.cwd;
    this.cwd = cwd;
    if (!place || !cwd) {
      this.state = undefined;
      this.stateCwd = undefined;
      this.item.hide();
      this.read(undefined);
      return;
    }
    this.item.text = `$(sync~spin) Sharedgraph`;
    this.item.tooltip = vscode.l10n.t('Reading the state of the graph');
    this.item.show();
    let state: StatusState;
    try {
      state = stateOf(await this.client.status(cwd, running.signal));
    } catch (error) {
      state = failedState(error);
    }
    if (running.signal.aborted) return;
    this.state = state;
    this.stateCwd = cwd;
    const nested = cwd !== place.folder.uri.fsPath;
    this.item.text = nested ? `${text(state)} (${basename(cwd)})` : text(state);
    this.item.tooltip = details(state).join('\n');
    this.read(state, cwd);
  }

  /** Reads the state again only when the place to ask moved to another directory. */
  async followFolder(): Promise<void> {
    if (activePlace()?.cwd !== this.cwd) await this.refresh();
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
    const actions = [
      { label: vscode.l10n.t('Refresh'), command: 'sharedgraph.refresh' },
      ...stateActions(state),
    ];
    const chosen = await vscode.window.showInformationMessage(
      title,
      { modal: true, detail: rest.join('\n') },
      ...actions.map((action) => action.label),
    );
    const action = actions.find((found) => found.label === chosen);
    if (action) await vscode.commands.executeCommand(action.command);
  }

  dispose(): void {
    this.running?.abort();
    this.item.dispose();
  }
}

function stateActions(state: StatusState): Action[] {
  if (state.kind === 'failed') return failureActions(state.failure, state.detail);
  return state.kind === 'current' ? [] : graphActions();
}

function text(state: StatusState): string {
  switch (state.kind) {
    case 'current':
      return `$(check) ${vscode.l10n.t('Sharedgraph: up to date')}`;
    case 'behind':
      return `$(history) ${behindText(state.answer.graph?.behind)}`;
    case 'none':
      return `$(circle-slash) ${vscode.l10n.t('Sharedgraph: no graph')}`;
    case 'failed':
      return failedText(state);
  }
}

function behindText(behind: number | null | undefined): string {
  if (!behind) return vscode.l10n.t('Sharedgraph: graph outdated');
  return behind === 1
    ? vscode.l10n.t('Sharedgraph: 1 commit behind')
    : vscode.l10n.t('Sharedgraph: {0} commits behind', behind);
}

function failedText(state: StatusState): string {
  switch (setupOf(state)) {
    case 'missing':
    case 'noRepository':
      return `$(warning) ${vscode.l10n.t('Sharedgraph: set up')}`;
    case 'outdated':
      return `$(warning) ${vscode.l10n.t('Sharedgraph: command too old')}`;
    case 'noGraph':
      return `$(circle-slash) ${vscode.l10n.t('Sharedgraph: no graph')}`;
    default:
      return `$(warning) ${vscode.l10n.t('Sharedgraph: failed')}`;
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
