import * as vscode from 'vscode';
import { MINIMUM_VERSION } from '../cli/client.js';
import type { FailureDetail, FailureKind } from '../types';

const INSTALL_PAGE =
  'https://hector-ae21.github.io/ai_sharedgraph-docs/latest/getting-started/installation/';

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
        return vscode.l10n.t('This folder is not a project that Sharedgraph knows. {0}', message);
      }
      return [message, detail.hint].filter(Boolean).join(' ');
  }
}

/**
 * Whether installing or updating Sharedgraph may fix a failure.
 *
 * @param kind - Why the command gave no answer.
 */
export function needsInstallation(kind: FailureKind): boolean {
  return kind === 'missing' || kind === 'outdated';
}

/** The button that opens the installation page. */
export function installAction(): string {
  return vscode.l10n.t('Open installation page');
}

/** Opens the installation page in the browser. */
export async function openInstallation(): Promise<void> {
  await vscode.env.openExternal(vscode.Uri.parse(INSTALL_PAGE));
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
  const actions = needsInstallation(kind) ? [installAction()] : [];
  void vscode.window.showWarningMessage(text, ...actions).then(async (chosen) => {
    if (chosen) await openInstallation();
  });
}
