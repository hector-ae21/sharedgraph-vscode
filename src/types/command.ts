/** How to start the installed command: a program and the arguments that come before its own. */
export interface Invocation {
  /** Absolute path of the program. */
  file: string;
  /** Arguments that go first, such as the script a Node.js program runs. */
  prefix: string[];
}

/** What a finished process left. */
export interface ProcessResult {
  /** Exit code. */
  code: number;
  /** Standard output. */
  stdout: string;
  /** Standard error. */
  stderr: string;
}

/** Bounds of one run. */
export interface RunOptions {
  /** Folder the program runs in. */
  cwd: string;
  /** Longest time the program may run, in milliseconds. */
  timeoutMs: number;
  /** Largest size of its output, in bytes. */
  maxBytes: number;
  /** Stops the program when aborted. */
  signal?: AbortSignal;
}

/** Why the command gave no answer. */
export type FailureKind =
  | 'missing'
  | 'path'
  | 'node'
  | 'outdated'
  | 'timeout'
  | 'cancelled'
  | 'output'
  | 'spawn'
  | 'invalid'
  | 'command';

/** What is known about a failure besides its kind. */
export interface FailureDetail {
  /** Error code of Sharedgraph, when the command reported one. */
  code?: string;
  /** What the command suggests doing. */
  hint?: string;
  /** Version found, for `outdated`. */
  version?: string;
}
