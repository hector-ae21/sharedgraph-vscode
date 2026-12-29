import type { FailureDetail, FailureKind } from '../types';

/** The command gave no answer. */
export class CommandFailure extends Error {
  /**
   * @param kind - Why.
   * @param message - What happened, in the words of the command when it spoke.
   * @param detail - What else is known.
   */
  constructor(
    readonly kind: FailureKind,
    message: string = kind,
    readonly detail: FailureDetail = {},
  ) {
    super(message);
  }
}
