import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { repositoryWithin } from '../../src/cli/paths.js';

describe('repository of a directory', () => {
  let root = '';
  const at = (...parts: string[]): string => join(root, ...parts);

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'sg-tree-'));
    await mkdir(at('folder', 'repository', '.git'), { recursive: true });
    await mkdir(at('folder', 'repository', 'src'), { recursive: true });
    await mkdir(at('folder', 'repository', 'nested', 'src'), { recursive: true });
    await mkdir(at('folder', 'repository', 'nested', '.git'), { recursive: true });
    await mkdir(at('folder', 'worktree', 'src'), { recursive: true });
    await writeFile(at('folder', 'worktree', '.git'), 'gitdir: elsewhere\n');
    await mkdir(at('folder', 'loose'), { recursive: true });
  });

  after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('finds the repository that holds it, the closest one when nested', () => {
    const top = at('folder');
    assert.equal(
      repositoryWithin(at('folder', 'repository', 'src'), top),
      at('folder', 'repository'),
    );
    assert.equal(
      repositoryWithin(at('folder', 'repository', 'nested', 'src'), top),
      at('folder', 'repository', 'nested'),
    );
  });

  it('takes a .git file, as worktrees and submodules have', () => {
    const found = repositoryWithin(at('folder', 'worktree', 'src'), at('folder'));
    assert.equal(found, at('folder', 'worktree'));
  });

  it('includes the top directory and finds nothing where there is none', () => {
    const top = at('folder', 'repository');
    assert.equal(repositoryWithin(at('folder', 'repository', 'src'), top), top);
    assert.equal(repositoryWithin(at('folder', 'loose'), at('folder')), null);
  });

  it('never looks above the top directory', () => {
    const src = at('folder', 'repository', 'src');
    assert.equal(repositoryWithin(src, src), null);
    assert.equal(repositoryWithin(at('folder'), at('folder', 'repository')), null);
  });
});
