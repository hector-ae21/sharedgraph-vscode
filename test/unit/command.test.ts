import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';
import { delimiter, dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Client } from '../../src/cli/client.js';
import { CommandFailure } from '../../src/cli/failure.js';
import { locate } from '../../src/cli/locate.js';
import { run } from '../../src/cli/run.js';
import { makeFake, type Fake } from '../support/fake.js';

const fails = (kind: string) => (error: unknown) =>
  error instanceof CommandFailure && error.kind === kind;

describe('command', () => {
  let fake: Fake;
  const path = process.env['PATH'] ?? '';

  before(async () => {
    fake = await makeFake();
    process.env['PATH'] = `${fake.bin}${delimiter}${dirname(process.execPath)}${delimiter}${path}`;
  });

  after(async () => {
    process.env['PATH'] = path;
    await rm(fake.root, { recursive: true, force: true, maxRetries: 10 });
  });

  const bounds = () => ({ cwd: fake.root, timeoutMs: 20_000, maxBytes: 100_000 });

  it('finds the command on PATH and never runs a batch file', async () => {
    const invocation = await locate('', { PATH: process.env['PATH'] });
    assert.doesNotMatch(invocation.file, /\.(cmd|bat)$/i);
    const { stdout } = await run(invocation, ['--version'], bounds());
    assert.equal(stdout.trim(), '1.2.0');
  });

  it('ignores relative entries of PATH', async () => {
    await assert.rejects(locate('', { PATH: '.' }), fails('missing'));
  });

  it('refuses a relative setting and reports one that names nothing', async () => {
    await assert.rejects(locate('sharedgraph'), fails('path'));
    await assert.rejects(locate(join(fake.root, 'nothing')), fails('missing'));
  });

  it('accepts a setting that names the script', async () => {
    const invocation = await locate(fake.script);
    const windows = process.platform === 'win32';
    assert.deepEqual(invocation.prefix, windows ? [fake.script] : []);
    if (!windows) assert.equal(invocation.file, fake.script);
  });

  it('passes arguments as they are', async () => {
    const symbol = 'a&b|c"d%PATH%$(x);';
    const invocation = await locate('');
    const { stdout } = await run(invocation, ['callers', '--', 'echo', symbol], bounds());
    assert.equal((JSON.parse(stdout) as { args: string[] }).args[3], symbol);
  });

  it('stops at the time and output bounds and when cancelled', async () => {
    const invocation = await locate('');
    await assert.rejects(
      run(invocation, ['callers', '--', 'sleep'], { ...bounds(), timeoutMs: 500 }),
      fails('timeout'),
    );
    await assert.rejects(run(invocation, ['callers', '--', 'flood'], bounds()), fails('output'));
    const running = new AbortController();
    setTimeout(() => running.abort(), 300);
    await assert.rejects(
      run(invocation, ['callers', '--', 'sleep'], { ...bounds(), signal: running.signal }),
      fails('cancelled'),
    );
  });

  it('reads status and queries, and reports the errors of the command', async () => {
    const client = new Client(() => '');
    const status = await client.status(fake.root);
    assert.equal(status.graph?.behind, 2);
    assert.equal(status.store, null);
    const answer = await client.query('impact', fake.root, '--deep', false);
    assert.equal(answer.targets[0]?.name, '--deep');
    assert.equal(answer.results[0]?.at.line, 3);
    await assert.rejects(client.query('callers', fake.root, 'nograph', true), (error: unknown) => {
      assert.ok(error instanceof CommandFailure);
      assert.equal(error.detail.code, 'graph.missing');
      assert.equal(error.detail.hint, 'Build one.');
      return true;
    });
  });

  it('refuses a version that is too old', async () => {
    process.env['FAKE_VERSION'] = '0.7.0';
    try {
      await assert.rejects(new Client(() => '').status(fake.root), fails('outdated'));
    } finally {
      delete process.env['FAKE_VERSION'];
    }
  });

  it('refuses a batch file that names no script', async (context) => {
    if (process.platform !== 'win32') return context.skip('Windows only');
    const batch = join(fake.root, 'other.cmd');
    await writeFile(batch, '@echo off\r\n');
    await assert.rejects(locate(batch), fails('path'));
  });
});
