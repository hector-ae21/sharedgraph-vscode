import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TSDocParser } from '@microsoft/tsdoc';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const parser = new TSDocParser();
const violations = [];

for (const folder of ['src', 'test', 'scripts']) {
  for (const entry of await readdir(join(root, folder), { recursive: true })) {
    if (!['.ts', '.mjs'].includes(extname(entry))) continue;
    const path = join(root, folder, entry);
    const text = await readFile(path, 'utf8');
    for (const { pos, end } of comments(path, text)) {
      const comment = text.slice(pos, end);
      const location = `${relative(root, path)}:${text.slice(0, pos).split('\n').length}`;
      if (!comment.startsWith('/**')) {
        violations.push(`${location}: only TSDoc block comments are permitted`);
        continue;
      }
      for (const message of parser.parseString(comment).log.messages) {
        violations.push(`${location}: ${message.text}`);
      }
    }
  }
}

if (violations.length > 0) {
  throw new Error(`Source policy violations:\n- ${violations.join('\n- ')}`);
}
console.log('Source comments are valid.');

function comments(path, text) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const found = new Map();
  const collect = (ranges) => {
    for (const range of ranges ?? []) found.set(range.pos, range);
  };
  const visit = (node) => {
    if (ts.isJSDoc(node)) return;
    collect(ts.getLeadingCommentRanges(text, node.pos));
    collect(ts.getTrailingCommentRanges(text, node.pos));
    collect(ts.getTrailingCommentRanges(text, node.end));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return [...found.values()];
}
