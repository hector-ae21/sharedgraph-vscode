import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { doneOf, setupOf } from '../../src/cli/state.js';
import type { FailureKind, StatusAnswer } from '../../src/types';

const answer: StatusAnswer = {
  project: 'github.com/example/project',
  head: 'b'.repeat(40),
  graph: null,
  store: null,
};

function failed(failure: FailureKind, code?: string) {
  const detail = code ? { code } : {};
  return { kind: 'failed' as const, failure, message: failure, detail };
}

describe('setup state', () => {
  it('asks for a repository when no folder is open or it is not a project', () => {
    assert.equal(setupOf(undefined), 'noRepository');
    assert.equal(setupOf(failed('command', 'project.unknown')), 'noRepository');
  });

  it('asks for a graph, or lets ask when there is one', () => {
    assert.equal(setupOf({ kind: 'none', answer }), 'noGraph');
    assert.equal(setupOf(failed('command', 'graph.missing')), 'noGraph');
    assert.equal(setupOf({ kind: 'current', answer }), 'ready');
    assert.equal(setupOf({ kind: 'behind', answer }), 'ready');
  });

  it('asks for the command when it is missing or too old', () => {
    assert.equal(setupOf(failed('missing')), 'missing');
    assert.equal(setupOf(failed('outdated')), 'outdated');
    assert.equal(setupOf(failed('timeout')), 'failed');
  });

  it('ticks the steps that the state shows as done, and none before anything is read', () => {
    const none = { command: false, repository: false, graph: false };
    assert.deepEqual(doneOf(undefined), none);
    for (const setup of ['missing', 'outdated', 'failed'] as const) {
      assert.deepEqual(doneOf(setup), none, setup);
    }
    assert.deepEqual(doneOf('noRepository'), { ...none, command: true });
    assert.deepEqual(doneOf('noGraph'), { command: true, repository: true, graph: false });
    assert.deepEqual(doneOf('ready'), { command: true, repository: true, graph: true });
  });
});
