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

  it('keeps the placeholders and the names of settings and commands in Spanish', async () => {
    const marks = (text: string): string[] => [...text.matchAll(/\{\d+\}|`[^`]+`/g)].flat().sort();
    const bundle = await json('l10n/bundle.l10n.es.json');
    const english = await json('package.nls.json');
    const spanish = await json('package.nls.es.json');
    const pairs = [
      ...Object.entries(bundle),
      ...Object.entries(english).map(([key, text]) => [text, spanish[key] ?? ''] as const),
    ];
    for (const [source, translation] of pairs) {
      assert.ok(translation?.trim(), source);
      assert.deepEqual(marks(translation as string), marks(source as string), source);
    }
  });

  it('writes no text of the manifest outside the package files', async () => {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as unknown;
    const literal: string[] = [];
    const visit = (value: unknown, key: string): void => {
      if (typeof value === 'object' && value !== null) {
        for (const [name, inner] of Object.entries(value)) visit(inner, name);
        return;
      }
      const texts = ['title', 'description', 'markdownDescription', 'contents', 'name'];
      if (!texts.includes(key) || typeof value !== 'string') return;
      if (!value.startsWith('%') && value !== 'Sharedgraph') literal.push(value);
    };
    visit((manifest as { contributes: unknown }).contributes, '');
    assert.deepEqual(literal, []);
  });

  it('starts every command title with the name, without a category', async () => {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      contributes: { commands: { title: string; category?: string }[] };
    };
    for (const file of ['package.nls.json', 'package.nls.es.json']) {
      const texts = await json(file);
      for (const { title, category } of manifest.contributes.commands) {
        assert.equal(category, undefined, title);
        assert.match(texts[title.slice(1, -1)] ?? '', /^Sharedgraph: /, `${file} ${title}`);
      }
    }
  });

  it('links only to commands that exist and ships the pictures of the walkthrough', async () => {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      contributes: {
        commands: { command: string }[];
        walkthroughs: { steps: { media: { svg: string } }[] }[];
      };
      files: string[];
    };
    const known = new Set(manifest.contributes.commands.map((found) => found.command));
    for (const file of ['package.nls.json', 'package.nls.es.json']) {
      for (const text of Object.values(await json(file))) {
        for (const [, command] of text.matchAll(/\(command:(sharedgraph\.\w+)\)/g)) {
          assert.ok(known.has(command as string), `${file} ${command}`);
        }
      }
    }
    assert.ok(manifest.files.includes('media/walkthrough/*.svg'));
    for (const walkthrough of manifest.contributes.walkthroughs) {
      for (const step of walkthrough.steps) await readFile(join(root, step.media.svg));
    }
  });

  it('has the same keys in both package files, all of them used', async () => {
    const english = await json('package.nls.json');
    const spanish = await json('package.nls.es.json');
    const manifest = await readFile(join(root, 'package.json'), 'utf8');
    const found = [...manifest.matchAll(/"%([a-zA-Z.]+)%"/g)].map((match) => match[1]);
    const used = [...new Set(found)];
    assert.deepEqual(Object.keys(english).sort(), [...used].sort());
    assert.deepEqual(Object.keys(spanish).sort(), [...used].sort());
  });
});
