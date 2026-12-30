import * as vscode from 'vscode';
import { activePlace } from './folder.js';

/**
 * Terminals where a command is left written for the person to run. The extension
 * never runs it: the person presses Enter.
 */
export class Terminals implements vscode.Disposable {
  private readonly opened = new Set<vscode.Terminal>();
  private readonly listeners: vscode.Disposable[];

  /**
   * @param finished - Called when a command ends in one of these terminals, as
   * far as shell integration tells, or when one is closed.
   */
  constructor(finished: () => void) {
    this.listeners = [
      vscode.window.onDidEndTerminalShellExecution((event) => {
        if (this.opened.has(event.terminal)) finished();
      }),
      vscode.window.onDidCloseTerminal((terminal) => {
        if (this.opened.delete(terminal)) finished();
      }),
    ];
  }

  /**
   * Opens a terminal in the repository that is asked about with a command written in it.
   *
   * @param command - The command.
   */
  write(command: string): void {
    const place = activePlace();
    const terminal = vscode.window.createTerminal({
      name: 'Sharedgraph',
      ...(place ? { cwd: place.cwd } : {}),
    });
    this.opened.add(terminal);
    terminal.show();
    terminal.sendText(command, false);
  }

  dispose(): void {
    for (const listener of this.listeners) listener.dispose();
  }
}
