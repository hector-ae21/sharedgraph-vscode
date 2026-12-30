import * as vscode from 'vscode';
import { MINIMUM_VERSION } from '../cli/client.js';
import type { Action, FailureDetail, FailureKind } from '../types';

/**
 * A failure in the words of the user.
 *
 * @param kind - Why the command gave no answer.
 * @param message - What happened.
 * @param detail - What else is known.
 * @returns One sentence or two.
 */
export function describeFailure(kind: FailureKind, message: string, detail: FailureDetail): string {
  switch (kind) {
    case 'missing':
      return vscode.l10n.t('The sharedgraph command was not found.');
    case 'outdated':
      return vscode.l10n.t(
        'Sharedgraph {0} is too old; version {1} or newer is needed.',
        detail.version ?? '',
        MINIMUM_VERSION,
      );
    case 'path':
      return vscode.l10n.t(
        'The sharedgraph.path setting or the launcher found cannot be used: {0}',
        message,
      );
    case 'node':
      return vscode.l10n.t('Node.js, which runs sharedgraph, was not found on PATH.');
    case 'timeout':
      return vscode.l10n.t('The sharedgraph command took too long and was stopped.');
    case 'cancelled':
      return vscode.l10n.t('Cancelled.');
    case 'output':
      return vscode.l10n.t('The sharedgraph command printed too much and was stopped.');
    case 'invalid':
      return vscode.l10n.t('The answer of the sharedgraph command could not be read.');
    case 'spawn':
      return vscode.l10n.t('The sharedgraph command could not be started: {0}', message);
    case 'command':
      if (detail.code === 'graph.missing') {
        return vscode.l10n.t('There is no graph for this project. {0}', detail.hint ?? '');
      }
      if (detail.code === 'project.unknown') {
        return vscode.l10n.t(
          'Not a project that Sharedgraph knows: open a file of the repository you want to ask about. {0}',
          message,
        );
      }
      return [message, detail.hint].filter(Boolean).join(' ');
  }
}

/**
 * The buttons that fetch a graph or build one.
 *
 * @returns The two actions.
 */
export function graphActions(): Action[] {
  return [
    { label: vscode.l10n.t('Pull the Shared Graph'), command: 'sharedgraph.pullGraph' },
    { label: vscode.l10n.t('Build the Graph'), command: 'sharedgraph.buildGraph' },
  ];
}

/**
 * The buttons that solve a failure.
 *
 * @param kind - Why the command gave no answer.
 * @param detail - What else is known.
 * @returns The actions, none when there is nothing to offer.
 */
export function failureActions(kind: FailureKind, detail: FailureDetail): Action[] {
  if (kind === 'missing' || kind === 'outdated') {
    const install =
      kind === 'missing'
        ? vscode.l10n.t('Install the Command')
        : vscode.l10n.t('Update the Command');
    return [
      { label: install, command: 'sharedgraph.installCommand' },
      {
        label: vscode.l10n.t('Open Installation Page'),
        command: 'sharedgraph.openInstallationPage',
      },
    ];
  }
  if (detail.code === 'graph.missing') return graphActions();
  if (detail.code === 'project.unknown') {
    return [{ label: vscode.l10n.t('Get Started'), command: 'sharedgraph.getStarted' }];
  }
  return [];
}

/**
 * Tells about a failure without waiting for the person to close the message.
 *
 * @param kind - Why the command gave no answer.
 * @param message - What happened.
 * @param detail - What else is known.
 */
export function showFailure(kind: FailureKind, message: string, detail: FailureDetail): void {
  if (kind === 'cancelled') return;
  const text = describeFailure(kind, message, detail);
  const actions = failureActions(kind, detail);
  const labels = actions.map((action) => action.label);
  void vscode.window.showWarningMessage(text, ...labels).then(async (chosen) => {
    const action = actions.find((found) => found.label === chosen);
    if (action) await vscode.commands.executeCommand(action.command);
  });
}
