import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { callerCount, expand, symbolQuery, targetOf } from '../../src/cli/chain.js';
import { CommandFailure } from '../../src/cli/failure.js';
import { limiter } from '../../src/cli/limit.js';
import { remember } from '../../src/cli/notified.js';
import type { CallResult, QueryAnswer, SymbolRef } from '../../src/types';

const ref = (name: string, line: number, file = 'a.ts'): SymbolRef => ({
  name,
  owner: null,
  file,
  line,
});

const result = (symbol: SymbolRef, target = 0): CallResult => ({
  ...symbol,
  target,
  at: { file: 'b.ts', line: 9 },
  depth: 1,
  via: null,
});

const answer = (targets: SymbolRef[], results: CallResult[]): QueryAnswer => ({
  kind: 'callers',
  graph: { commit: 'c'.repeat(40), behind: 0 },
  found: targets.length > 0,
  targets,
  results,
  tests: [],
  unresolved: [],
  omittedTargets: 0,
  omittedResults: 0,
  truncated: false,
});

describe('chain', () => {
  const start = ref('parse', 3);

  it('asks about one definition', () => {
    assert.equal(symbolQuery(start), 'parse@a.ts');
    assert.equal(symbolQuery({ ...start, owner: 'Reader' }), 'Reader.parse@a.ts');
  });

  it('picks the definition by its place, or none when several could be it', () => {
    const others = [ref('parse', 30), ref('parse', 3)];
    assert.equal(targetOf(answer(others, []), start), 1);
    assert.equal(targetOf(answer([ref('parse', 4)], []), start), 0);
    assert.equal(targetOf(answer([ref('parse', 30), ref('parse', 40)], []), start), null);
    assert.equal(targetOf(answer([ref('parse', 3, 'z/a.ts')], []), start), null);
  });

  it('marks what is already above and opens the right place', () => {
    const load = ref('load', 1);
    const found = answer([load], [result(start), result(ref('main', 5)), result(load, 1)]);
    const up = expand(found, 'callers', [start, load]);
    assert.deepEqual(
      up.steps.map((step) => [step.symbol.name, step.cycle, step.open.file]),
      [
        ['parse', true, 'b.ts'],
        ['main', false, 'b.ts'],
      ],
    );
    assert.equal(expand(found, 'calls', [load]).steps[1]?.open.file, 'a.ts');
  });

  it('gives a number only when it cannot be that of another definition', () => {
    const sure = answer([start], [result(ref('main', 5))]);
    assert.equal(callerCount(sure, 'a.ts', 2, 3), 1);
    assert.equal(callerCount(answer([start], []), 'a.ts', 3, 3), 0);
    for (const unsure of [
      answer([start, ref('parse', 30)], []),
      answer([ref('parse', 3, 'z/a.ts')], []),
      answer([ref('parse', 30)], []),
      answer([], []),
      { ...sure, unresolved: [{ callee: 'parse', name: 'x', file: 'c.ts', line: 1 }] },
      { ...sure, omittedResults: 1 },
      { ...sure, omittedTargets: 1 },
      { ...sure, truncated: true },
    ]) {
      assert.equal(callerCount(unsure, 'a.ts', 2, 3), null, JSON.stringify(unsure));
    }
  });

  it('runs a few tasks at once and never starts a cancelled one', async () => {
    const turn = limiter(2);
    let running = 0;
    let most = 0;
    let started = 0;
    const task = async (): Promise<void> => {
      started++;
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running--;
    };
    const signal = new AbortController().signal;
    const stopped = new AbortController();
    const all = [1, 2, 3, 4, 5].map(() => turn(task, signal));
    const cancelled = turn(task, stopped.signal);
    stopped.abort();
    await assert.rejects(cancelled, CommandFailure);
    await Promise.all(all);
    await turn(task, signal);
    assert.equal(most, 2);
    assert.equal(started, 6);
  });

  it('tells about each commit of HEAD once, and keeps a bounded list', () => {
    assert.equal(remember(['a'], 'a'), null);
    assert.deepEqual(remember(['a'], 'b'), ['a', 'b']);
    const many = Array.from({ length: 30 }, (_, index) => String(index));
    assert.equal(remember(many, 'x')?.length, 20);
  });
});
