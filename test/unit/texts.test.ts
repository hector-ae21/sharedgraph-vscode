import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import ts from 'typescript';

const root = join(__dirname, '..', '..', '..');

async function json(path: string): Promise<Record<string, string>> {
  return JSON.parse(await readFile(join(root, path), 'utf8')) as Record<string, string>;
}

async function messages(): Promise<Set<string>> {
  const found = new Set<string>();
  const folder = join(root, 'src');
  for (const entry of await readdir(folder, { recursive: true })) {
    if (!entry.endsWith('.ts')) continue;
    const text = await readFile(join(folder, entry), 'utf8');
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && node.expression.getText() === 'vscode.l10n.t') {
        const [first] = node.arguments;
        assert.ok(first && ts.isStringLiteral(first), `${entry}: ${node.getText()}`);
        found.add(first.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(entry, text, ts.ScriptTarget.Latest, true));
  }
  return found;
}

describe('texts', () => {
  it('has a Spanish text for every message and no other', async () => {
    const spanish = await json('l10n/bundle.l10n.es.json');
    assert.deepEqual(Object.keys(spanish).sort(), [...(await messages())].sort());
  });

  it('has the same keys in both package files, all of them used', async () => {
    const english = await json('package.nls.json');
    const spanish = await json('package.nls.es.json');
    const manifest = await readFile(join(root, 'package.json'), 'utf8');
    const used = [...manifest.matchAll(/"%([a-zA-Z.]+)%"/g)].map((match) => match[1]);
    assert.deepEqual(Object.keys(english).sort(), [...used].sort());
    assert.deepEqual(Object.keys(spanish).sort(), [...used].sort());
  });
});
