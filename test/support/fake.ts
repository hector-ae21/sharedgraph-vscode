import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = `
const args = process.argv.slice(2);
const print = (data) => process.stdout.write(JSON.stringify(data));
const version = process.env.FAKE_VERSION || '1.2.0';
const symbol = args[args.indexOf('--') + 1];
const graph = { commit: 'a'.repeat(40), behind: 2, changedFiles: 0 };
if (args[0] === '--version') process.stdout.write(version + '\\n');
else if (args[0] === 'status') {
  print({
    project: { key: 'github.com/example/' + require('node:path').basename(process.cwd()) },
    head: 'b'.repeat(40),
    graph: { ...graph, branch: 'main', builtAt: '2026-01-01T00:00:00.000Z',
      counts: { nodes: 3, edges: 2 }, outdated: true },
    store: { url: null, commit: null },
  });
  process.exitCode = 3;
} else if (args[0] === 'path') {
  const to = args[args.indexOf('--') + 2];
  const missing = [symbol, to].filter((name) => name === 'absent');
  const steps = missing.length ? [] : [
    { name: symbol, owner: null, file: 'src/app.ts', line: 2, at: null },
    { name: to, owner: null, file: 'src/app.ts', line: 1, at: { file: 'src/app.ts', line: 3 } },
  ];
  print({ kind: 'path', from: symbol, to, graph, found: steps.length > 0, missing, steps,
    truncated: false });
} else if (symbol === 'sleep') setTimeout(() => {}, 60000);
else if (symbol === 'flood') process.stdout.write('x'.repeat(1 << 20));
else if (symbol === 'echo') print({ args, cwd: process.cwd() });
else if (symbol === 'nograph') {
  print({ error: { code: 'graph.missing', message: 'There is no graph.', hint: 'Build one.' } });
  process.exitCode = 3;
} else {
  const name = symbol.split('@')[0].split('.').pop();
  const found = name !== 'absent';
  const target = { name, owner: null, file: 'src/app.ts', line: name === 'main' ? 2 : 1 };
  const other = name === 'main' ? { name: 'greet', line: 1 } : { name: 'main', line: 2 };
  const call = { target: 0, ...other, owner: null, file: 'src/app.ts',
    at: { file: 'src/app.ts', line: 3 }, depth: 1, via: null, source: 'graph' };
  const list = found ? [call] : [];
  const targets = found ? [target] : [];
  if (name === 'twice') targets.push({ ...target, file: 'src/other.ts' });
  const loose = { callee: name, name: 'load', file: 'src/app.ts', line: 3 };
  const common = { kind: args[0], query: symbol, graph, found, targets,
    unresolved: name === 'loose' ? [loose] : [], truncated: false };
  print(args[0] === 'impact'
    ? { ...common, callers: list, tests: [],
        omitted: { targets: 0, callers: 0, tests: 0, unresolved: 0, files: 0 } }
    : { ...common, results: list,
        omitted: { targets: 0, results: 0, unresolved: 0, files: 0 } });
}
`;

/** A command that answers like `sharedgraph`, installed as npm installs one. */
export interface Fake {
  /** Temporary folder that holds everything. */
  root: string;
  /** Folder to put on `PATH`. */
  bin: string;
  /** The script behind the command. */
  script: string;
}

/**
 * Writes the fake command: a shim batch file on Windows and an executable script
 * elsewhere.
 *
 * @returns Where it is.
 */
export async function makeFake(): Promise<Fake> {
  const root = await mkdtemp(join(tmpdir(), 'sg-fake-'));
  const bin = join(root, 'bin folder');
  const windows = process.platform === 'win32';
  const folder = windows ? join(bin, 'node_modules', 'sharedgraph', 'bin') : bin;
  await mkdir(folder, { recursive: true });
  const script = join(folder, windows ? 'sharedgraph.js' : 'sharedgraph');
  await writeFile(script, `#!/usr/bin/env node\n${SCRIPT}`, { mode: 0o755 });
  if (windows) {
    await writeFile(
      join(bin, 'sharedgraph.cmd'),
      '@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\sharedgraph\\bin\\sharedgraph.js" %*\r\n',
    );
  }
  return { root, bin, script };
}
