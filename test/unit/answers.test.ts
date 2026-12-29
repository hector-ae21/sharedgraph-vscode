import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CommandFailure } from '../../src/cli/failure.js';
import { parseAnswer, parseStatus } from '../../src/cli/parse.js';
import { fileInside, projectRoot } from '../../src/cli/paths.js';
import { groupByFile } from '../../src/cli/results.js';
import { stateOf } from '../../src/cli/state.js';
import { isSymbol } from '../../src/cli/symbol.js';

const call = (target: number, name: string, file: string, line: number) => ({
  target,
  name,
  owner: null,
  file,
  line: 1,
  at: { file, line },
  depth: 1,
  via: null,
  source: 'graph',
});

const base = {
  graph: { commit: 'c'.repeat(40), behind: null, changedFiles: 0 },
  found: true,
  targets: [
    { name: 'parse', owner: null, file: 'a.ts', line: 1 },
    { name: 'parse', owner: 'Reader', file: 'b.ts', line: 1 },
  ],
  unresolved: [{ callee: 'x.parse', name: 'load', file: 'c.ts', line: 4 }],
  truncated: false,
};

describe('answers', () => {
  it('groups callers by file and keeps one definition', () => {
    const answer = parseAnswer(
      'callers',
      JSON.stringify({
        ...base,
        results: [call(0, 'two', 'b.ts', 9), call(0, 'one', 'b.ts', 2), call(1, 'x', 'a.ts', 3)],
        omitted: { targets: 0, results: 5, unresolved: 0, files: 0 },
      }),
    );
    assert.equal(answer.omittedResults, 5);
    const groups = groupByFile(answer, 0);
    assert.deepEqual(
      groups.map((group) => [group.file, group.entries.map((entry) => entry.label)]),
      [
        ['b.ts', ['one', 'two']],
        ['c.ts', ['load']],
      ],
    );
  });

  it('opens callees at their definition', () => {
    const answer = parseAnswer(
      'calls',
      JSON.stringify({
        ...base,
        unresolved: [],
        results: [{ ...call(0, 'read', 'a.ts', 7), file: 'z.ts', line: 20 }],
        omitted: { targets: 0, results: 0, unresolved: 0, files: 0 },
      }),
    );
    const [group] = groupByFile(answer, null);
    assert.equal(group?.file, 'z.ts');
    assert.equal(group?.entries[0]?.line, 20);
    assert.equal(group?.entries[0]?.calledAt, 'a.ts:7');
  });

  it('keeps the tests of an impact apart', () => {
    const answer = parseAnswer(
      'impact',
      JSON.stringify({
        ...base,
        callers: [],
        tests: [call(0, 'spec', 'a.test.ts', 1)],
        omitted: { targets: 0, callers: 1, tests: 2, unresolved: 0, files: 0 },
      }),
    );
    assert.equal(answer.omittedResults, 3);
    assert.equal(groupByFile(answer, 0)[0]?.entries[0]?.kind, 'test');
  });

  it('refuses what is not an answer', () => {
    for (const text of ['', 'nope', '[]', '{}']) {
      assert.throws(() => parseAnswer('callers', text), CommandFailure);
    }
  });

  it('tells a project without a graph apart', () => {
    const status = parseStatus(
      JSON.stringify({
        project: { key: 'host/o/n' },
        head: 'd'.repeat(40),
        graph: null,
        store: { url: 'https://example.com/graphs.git' },
      }),
    );
    assert.equal(stateOf(status).kind, 'none');
  });

  it('accepts only words that can be a name', () => {
    assert.ok(isSymbol('parseConfig'));
    for (const word of ['', 'two words', 'a\u0000b', 'x'.repeat(201)]) assert.ok(!isSymbol(word));
  });

  it('resolves files inside the workspace only', async () => {
    const temporary = await mkdtemp(join(tmpdir(), 'sg-paths-'));
    try {
      const root = join(temporary, 'repo');
      const folder = join(root, 'packages', 'one');
      await mkdir(join(root, '.git'), { recursive: true });
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, 'in.ts'), '');
      await writeFile(join(root, 'out.ts'), '');
      assert.equal(await projectRoot(folder), root);
      assert.equal(await fileInside(root, 'packages/one/in.ts', [folder]), join(folder, 'in.ts'));
      for (const file of ['out.ts', '../repo/out.ts', join(folder, 'in.ts'), 'none.ts']) {
        assert.equal(await fileInside(root, file, [folder]), null, file);
      }
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });
});
