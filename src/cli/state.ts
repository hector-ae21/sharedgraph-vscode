import type { DoneSteps, SetupState, StatusAnswer, StatusState } from '../types';
import { CommandFailure } from './failure.js';

/**
 * The state of the status bar for an answer of `status`.
 *
 * @param answer - The answer.
 * @returns `none`, `behind` or `current`.
 */
export function stateOf(answer: StatusAnswer): StatusState {
  if (!answer.graph) return { kind: 'none', answer };
  return { kind: answer.graph.outdated ? 'behind' : 'current', answer };
}

/**
 * The state of the status bar for a failed `status`.
 *
 * @param error - The failure.
 * @returns The failed state.
 */
export function failedState(error: unknown): StatusState {
  if (error instanceof CommandFailure) {
    return { kind: 'failed', failure: error.kind, message: error.message, detail: error.detail };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { kind: 'failed', failure: 'spawn', message, detail: {} };
}

/**
 * What is left to do before a question can be asked.
 *
 * @param state - The last state read, or `undefined` when no folder is open.
 * @returns `ready` when there is a graph, up to date or not.
 */
export function setupOf(state: StatusState | undefined): SetupState {
  if (!state) return 'noRepository';
  if (state.kind !== 'failed') return state.kind === 'none' ? 'noGraph' : 'ready';
  if (state.failure === 'missing' || state.failure === 'outdated') return state.failure;
  if (state.detail.code === 'project.unknown') return 'noRepository';
  if (state.detail.code === 'graph.missing') return 'noGraph';
  return 'failed';
}

/**
 * Which steps of the walkthrough are done.
 *
 * @param setup - The setup state, or `undefined` when nothing was read, as
 * without an open folder.
 * @returns One flag for each step that a state can complete.
 */
export function doneOf(setup: SetupState | undefined): DoneSteps {
  const graph = setup === 'ready';
  const repository = graph || setup === 'noGraph';
  return { command: repository || setup === 'noRepository', repository, graph };
}
