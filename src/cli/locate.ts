import { constants } from 'node:fs';
import { access, readFile, stat } from 'node:fs/promises';
import { posix, win32 } from 'node:path';
import type { Invocation } from '../types';
import { CommandFailure } from './failure.js';

const SCRIPT = /\.[cm]?js$/i;
const BATCH = /\.(cmd|bat)$/i;
const SHIM_SCRIPT = /"%(?:~dp0|dp0%)\\?([^"%]+\.[cm]?js)"/i;

/**
 * Finds how to start `sharedgraph` without a shell. Only absolute entries of
 * `PATH` are searched, so that the folder of a project never provides the
 * program. A batch file, such as the shim npm writes on Windows, is not run: the
 * script it names is given to Node.js instead.
 *
 * @param configured - The value of the setting, empty to search `PATH`.
 * @param env - The environment that holds `PATH`.
 * @param platform - The platform the program runs on.
 * @returns The program and its first arguments.
 * @throws A `CommandFailure`: `missing`, `path` for a setting that cannot be
 * used, or `node` when Node.js is needed and not found.
 */
export async function locate(
  configured: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): Promise<Invocation> {
  const paths = platform === 'win32' ? win32 : posix;
  const given = configured.trim();
  let file: string | null;
  if (given) {
    if (!paths.isAbsolute(given)) {
      throw new CommandFailure('path', 'The setting is not an absolute path.');
    }
    const windowsShim = platform === 'win32' && !paths.extname(given);
    file = windowsShim && (await isFile(`${given}.cmd`)) ? `${given}.cmd` : given;
    if (!(await isFile(file))) throw new CommandFailure('missing');
  } else {
    const names = platform === 'win32' ? ['sharedgraph.exe', 'sharedgraph.cmd'] : ['sharedgraph'];
    file = await search(names, env, platform);
    if (!file) throw new CommandFailure('missing');
  }
  if (SCRIPT.test(file)) {
    return { file: await node(paths.dirname(file), env, platform), prefix: [file] };
  }
  if (platform === 'win32' && BATCH.test(file)) {
    const named = SHIM_SCRIPT.exec(await readFile(file, 'utf8'))?.[1];
    const script = named ? paths.resolve(paths.dirname(file), named) : null;
    if (!script || !(await isFile(script))) {
      throw new CommandFailure('path', 'The batch file does not name a script that exists.');
    }
    return { file: await node(paths.dirname(file), env, platform), prefix: [script] };
  }
  return { file, prefix: [] };
}

async function node(
  beside: string,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): Promise<string> {
  const name = platform === 'win32' ? 'node.exe' : 'node';
  if (platform === 'win32') {
    const own = win32.join(beside, name);
    if (await isFile(own)) return own;
  }
  const found = await search([name], env, platform);
  if (!found) throw new CommandFailure('node');
  return found;
}

async function search(
  names: string[],
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): Promise<string | null> {
  const paths = platform === 'win32' ? win32 : posix;
  const list = env['PATH'] ?? env['Path'] ?? '';
  for (const entry of list.split(paths.delimiter)) {
    const folder = entry.replace(/^"(.*)"$/, '$1');
    if (!folder || !paths.isAbsolute(folder)) continue;
    for (const name of names) {
      const candidate = paths.join(folder, name);
      if (!(await isFile(candidate))) continue;
      if (platform === 'win32' || (await isExecutable(candidate))) return candidate;
    }
  }
  return null;
}

async function isFile(path: string): Promise<boolean> {
  return stat(path).then(
    (found) => found.isFile(),
    () => false,
  );
}

async function isExecutable(path: string): Promise<boolean> {
  return access(path, constants.X_OK).then(
    () => true,
    () => false,
  );
}
