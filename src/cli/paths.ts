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
