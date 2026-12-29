import type { Invocation, PathAnswer, QueryAnswer, QueryKind, StatusAnswer } from '../types';
import { CommandFailure } from './failure.js';
import { locate } from './locate.js';
import { parseAnswer, parsePath, parseStatus } from './parse.js';
import { run } from './run.js';

/** Oldest version whose `--json` answers keep their keys. */
export const MINIMUM_VERSION = '1.0.0';

const STATUS_TIMEOUT = 30_000;
const QUERY_TIMEOUT = 120_000;
const MAX_BYTES = 8 * 1024 * 1024;
const LIMIT = '200';

/** The read-only commands of the installed `sharedgraph`. */
export class Client {
  private readonly supported = new Set<string>();

  /**
   * @param configured - Gives the current value of the path setting.
   */
  constructor(private readonly configured: () => string) {}

  /**
   * Which graph the project of a folder has.
   *
   * @param cwd - A folder of the project.
   * @param signal - Stops the command.
   * @returns The answer of `status`.
   * @throws A `CommandFailure`.
   */
  async status(cwd: string, signal?: AbortSignal): Promise<StatusAnswer> {
    const output = await this.ask(['status', '--json'], cwd, STATUS_TIMEOUT, signal);
    return parseStatus(output);
  }

  /**
   * Asks about a symbol.
   *
   * @param kind - The query.
   * @param cwd - A folder of the project.
   * @param symbol - `name` or `name@file`; never read as an option.
   * @param deep - Follow `callers` and `calls` further than one step.
   * @param signal - Stops the command.
   * @returns The answer.
   * @throws A `CommandFailure`.
   */
  async query(
    kind: QueryKind,
    cwd: string,
    symbol: string,
    deep: boolean,
    signal?: AbortSignal,
  ): Promise<QueryAnswer> {
    const args = [kind, '--json', '--limit', LIMIT];
    if (deep && kind !== 'impact') args.push('--deep');
    args.push('--', symbol);
    return parseAnswer(kind, await this.ask(args, cwd, QUERY_TIMEOUT, signal));
  }

  /**
   * The shortest chain of calls from one function to another.
   *
   * @param cwd - A folder of the project.
   * @param from - Start, written as for `query`; never read as an option.
   * @param to - End, written the same way.
   * @param signal - Stops the command.
   * @returns The answer.
   * @throws A `CommandFailure`.
   */
  async path(cwd: string, from: string, to: string, signal?: AbortSignal): Promise<PathAnswer> {
    const args = ['path', '--json', '--', from, to];
    return parsePath(await this.ask(args, cwd, QUERY_TIMEOUT, signal));
  }

  private async ask(
    args: string[],
    cwd: string,
    timeoutMs: number,
    signal: AbortSignal | undefined,
  ): Promise<string> {
    const invocation = await locate(this.configured());
    const bounds = { cwd, timeoutMs, maxBytes: MAX_BYTES, ...(signal ? { signal } : {}) };
    await this.requireVersion(invocation, bounds);
    const { stdout, stderr, code } = await run(invocation, args, bounds);
    if (!stdout.trim()) {
      throw new CommandFailure('command', stderr.trim() || `Exit code ${code}.`);
    }
    return stdout;
  }

  private async requireVersion(
    invocation: Invocation,
    bounds: Parameters<typeof run>[2],
  ): Promise<void> {
    const key = [invocation.file, ...invocation.prefix].join('\0');
    if (this.supported.has(key)) return;
    const { stdout, stderr, code } = await run(invocation, ['--version'], bounds);
    const version = /^(\d+)\.(\d+)\.(\d+)/.exec(stdout.trim());
    if (code !== 0 || !version) {
      throw new CommandFailure('command', stderr.trim() || `Exit code ${code}.`);
    }
    if (Number(version[1]) < Number(MINIMUM_VERSION.split('.')[0])) {
      throw new CommandFailure('outdated', 'outdated', { version: version[0] });
    }
    this.supported.add(key);
  }
}
