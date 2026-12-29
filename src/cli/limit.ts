import { CommandFailure } from './failure.js';

/**
 * Bounds how many tasks run at once. A task whose signal is aborted before its
 * turn is never started.
 *
 * @param size - Most tasks running at once.
 * @returns A function that runs a task in its turn.
 */
export function limiter(
  size: number,
): <T>(task: () => Promise<T>, signal: AbortSignal) => Promise<T> {
  const waiting: (() => void)[] = [];
  let running = 0;
  return async <T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> => {
    if (running >= size) await new Promise<void>((resolve) => waiting.push(resolve));
    else running++;
    try {
      if (signal.aborted) throw new CommandFailure('cancelled');
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}
