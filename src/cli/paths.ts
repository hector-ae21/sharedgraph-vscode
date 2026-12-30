import { existsSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/**
 * The root of the Git working tree that holds a folder, which is what paths in
 * the answers of the command are relative to.
 *
 * @param folder - An absolute path.
 * @returns The closest folder with `.git`, or the folder itself when there is none.
 */
export async function projectRoot(folder: string): Promise<string> {
  for (let current = folder; ; current = dirname(current)) {
    const found = await stat(join(current, '.git')).then(
      () => true,
      () => false,
    );
    if (found) return current;
    if (dirname(current) === current) return folder;
  }
}

/**
 * The closest Git working tree from a directory up to another one, both included.
 * A `.git` entry may be a directory or, in worktrees and submodules, a file.
 *
 * @param directory - Where the search starts, an absolute path.
 * @param top - Where it stops; nothing above it is looked at.
 * @returns The directory that holds `.git`, or `null` when there is none.
 */
export function repositoryWithin(directory: string, top: string): string | null {
  for (let current = directory; ; current = dirname(current)) {
    const inside = relative(top, current);
    if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return null;
    if (existsSync(join(current, '.git'))) return inside ? current : top;
    if (!inside || dirname(current) === current) return null;
  }
}

/**
 * The file a path of an answer names, only when it is inside one of the folders
 * once links are followed.
 *
 * @param root - Root of the project.
 * @param file - Path relative to the root, as the command wrote it.
 * @param folders - The folders of the workspace.
 * @returns The absolute path, or `null` when the file does not exist or is outside.
 */
export async function fileInside(
  root: string,
  file: string,
  folders: readonly string[],
): Promise<string | null> {
  if (!file || isAbsolute(file) || file.includes('\0')) return null;
  const path = resolve(root, file);
  const real = await realpath(path).catch(() => null);
  if (real === null) return null;
  for (const folder of folders) {
    const base = await realpath(folder).catch(() => null);
    if (base === null) continue;
    const inside = relative(base, real);
    if (inside && inside !== '..' && !inside.startsWith(`..${sep}`) && !isAbsolute(inside)) {
      return path;
    }
  }
  return null;
}
