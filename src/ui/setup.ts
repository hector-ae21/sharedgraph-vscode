import * as vscode from 'vscode';
import type { WalkthroughSteps } from './done.js';
import { Terminals } from './terminal.js';

const INSTALL_PAGE = 'https://docs.harrechea.dev/sharedgraph/getting-started/installation/';
const WALKTHROUGH = 'sharedgraph.start';

const WRITTEN = {
  'sharedgraph.installCommand': 'npm install --global sharedgraph',
  'sharedgraph.pullGraph': 'sharedgraph pull',
  'sharedgraph.buildGraph': 'sharedgraph build',
};

/**
 * The commands that help to get from a fresh installation to a first answer.
 *
 * @param extension - Identifier of the extension, which names its walkthrough.
 * @param finished - Called when something may have changed in a terminal.
 * @param steps - The context keys of the walkthrough.
 * @returns What has to be disposed.
 */
export function registerSetup(
  extension: string,
  finished: () => void,
  steps: WalkthroughSteps,
): vscode.Disposable[] {
  const terminals = new Terminals(finished);
  return [
    terminals,
    ...Object.entries(WRITTEN).map(([command, text]) =>
      vscode.commands.registerCommand(command, () => terminals.write(text)),
    ),
    vscode.commands.registerCommand('sharedgraph.openInstallationPage', () =>
      vscode.env.openExternal(vscode.Uri.parse(INSTALL_PAGE)),
    ),
    vscode.commands.registerCommand('sharedgraph.getStarted', () =>
      steps.open(() =>
        vscode.commands.executeCommand(
          'workbench.action.openWalkthrough',
          `${extension}#${WALKTHROUGH}`,
          false,
        ),
      ),
    ),
  ];
}
