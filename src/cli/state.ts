import type { StatusAnswer, StatusState } from '../types';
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
