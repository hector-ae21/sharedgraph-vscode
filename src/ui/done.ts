import * as vscode from 'vscode';
import { doneOf } from '../cli/state.js';
import type { SetupState } from '../types';

const AFTER_ACTIVATION = 6000;
const AFTER_OPENING = 1000;

/**
 * The context keys that tick the steps of the walkthrough. VS Code never ticks a
 * step whose condition already holds when it registers the step, so the keys stay
 * false until the walkthrough has had time to be registered.
 */
export class WalkthroughSteps implements vscode.Disposable {
  private setup: SetupState | undefined;
  private released = false;
  private timer: NodeJS.Timeout | undefined;

  constructor() {
    this.apply();
    this.releaseAfter(AFTER_ACTIVATION);
  }

  /**
   * Takes a new state.
   *
   * @param setup - The setup state, or `undefined` when nothing was read.
   */
  update(setup: SetupState | undefined): void {
    this.setup = setup;
    if (this.released) this.apply();
  }

  /**
   * Opens the walkthrough with the keys held back.
   *
   * @param walkthrough - Opens it.
   */
  async open(walkthrough: () => Thenable<unknown>): Promise<void> {
    clearTimeout(this.timer);
    this.released = false;
    this.apply();
    try {
      await walkthrough();
    } finally {
      this.releaseAfter(AFTER_OPENING);
    }
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private releaseAfter(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.released = true;
      this.apply();
    }, delay);
  }

  private apply(): void {
    const done = doneOf(this.released ? this.setup : undefined);
    for (const [step, value] of Object.entries(done)) {
      void vscode.commands.executeCommand('setContext', `sharedgraph.done.${step}`, value);
    }
  }
}
