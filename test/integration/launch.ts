import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runTests } from '@vscode/test-electron';
import { makeFake } from '../support/fake.js';

async function main(): Promise<void> {
  delete process.env['ELECTRON_RUN_AS_NODE'];
  const fake = await makeFake();
  const temporary = await mkdtemp(join(tmpdir(), 'sg-it-'));
  try {
    const workspace = join(temporary, 'workspace');
    const user = join(temporary, 'user');
    await mkdir(join(workspace, '.git'), { recursive: true });
    await mkdir(join(workspace, 'src'), { recursive: true });
    await mkdir(join(user, 'User'), { recursive: true });
    await writeFile(
      join(workspace, 'src', 'app.ts'),
      'function greet() {}\nfunction main() {\n  greet();\n}\n',
    );
    await mkdir(join(workspace, 'nested', '.git'), { recursive: true });
    await writeFile(join(workspace, 'nested', 'other.ts'), 'function other() {}\n');
    await writeFile(
      join(user, 'User', 'settings.json'),
      JSON.stringify({ 'sharedgraph.path': fake.script, 'git.enabled': true }),
    );
    await runTests({
      extensionDevelopmentPath: resolve(__dirname, '..', '..', '..'),
      extensionTestsPath: resolve(__dirname, 'suite.js'),
      launchArgs: [
        workspace,
        `--user-data-dir=${user}`,
        `--extensions-dir=${join(temporary, 'extensions')}`,
        '--disable-workspace-trust',
        '--skip-welcome',
        '--skip-release-notes',
      ],
    });
  } finally {
    await rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    await rm(fake.root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
