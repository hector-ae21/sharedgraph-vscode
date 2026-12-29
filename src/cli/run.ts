import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import type { Invocation, ProcessResult, RunOptions } from '../types';
import { CommandFailure } from './failure.js';

/**
 * Runs the command without a shell, bounded in time and output. Stopping it
 * also stops the programs it started.
 *
 * @param invocation - The program and its first arguments.
 * @param args - The arguments, passed as they are.
 * @param options - Folder, bounds and cancellation.
 * @returns The exit code and what was written.
 * @throws A `CommandFailure`: `timeout`, `cancelled`, `output`, `missing` or `spawn`.
 */
export function run(
  invocation: Invocation,
  args: string[],
  options: RunOptions,
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new CommandFailure('cancelled'));
      return;
    }
    const child = spawn(invocation.file, [...invocation.prefix, ...args], {
      cwd: options.cwd,
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let size = 0;
    let settled = false;
    const finish = (): boolean => {
      if (settled) return false;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', cancel);
      return true;
    };
    const stop = (failure: CommandFailure): void => {
      if (!finish()) return;
      kill(child);
      reject(failure);
    };
    const cancel = (): void => stop(new CommandFailure('cancelled'));
    const timer = setTimeout(() => stop(new CommandFailure('timeout')), options.timeoutMs);
    options.signal?.addEventListener('abort', cancel);
    const collect = (chunks: Buffer[]) => (chunk: Buffer) => {
      size += chunk.length;
      if (size > options.maxBytes) stop(new CommandFailure('output'));
      else chunks.push(chunk);
    };
    child.stdout.on('data', collect(stdout));
    child.stderr.on('data', collect(stderr));
    child.on('error', (error: NodeJS.ErrnoException) => {
      stop(new CommandFailure(error.code === 'ENOENT' ? 'missing' : 'spawn', error.message));
    });
    child.on('close', (code) => {
      if (!finish()) return;
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      });
    });
  });
}

function kill(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (process.platform === 'win32') {
    const system = process.env['SystemRoot'] ?? 'C:\\Windows';
    spawn(join(system, 'System32', 'taskkill.exe'), ['/pid', String(child.pid), '/t', '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    }).on('error', () => child.kill());
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    child.kill('SIGKILL');
  }
}
