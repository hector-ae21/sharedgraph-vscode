import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommandFailure } from '../../src/cli/failure.js';
import { MAP_COLUMN, MAP_EXPANDED, neighbourhood, pathMap } from '../../src/cli/neighbourhood.js';
import { renderPage } from '../../src/cli/page.js';
import { parsePath } from '../../src/cli/parse.js';
import type { ChainDirection, Page, QueryAnswer, SymbolRef } from '../../src/types';

const ref = (name: string, line = 1): SymbolRef => ({ name, owner: null, file: 'a.ts', line });

const answer = (target: SymbolRef, found: SymbolRef[]): QueryAnswer => ({
  kind: 'callers',
  graph: { commit: 'c'.repeat(40), behind: 0 },
  found: true,
  targets: [target],
  results: found.map((symbol) => ({
    ...symbol,
    target: 0,
    at: { file: 'a.ts', line: 1 },
    depth: 1,
    via: null,
  })),
  tests: [],
  unresolved: [],
  omittedTargets: 0,
  omittedResults: 0,
  truncated: false,
});

const calls: Record<string, string[]> = { main: ['load'], load: ['parse'], parse: ['main'] };

async function ask(direction: ChainDirection, symbol: SymbolRef): Promise<QueryAnswer> {
  const names =
    direction === 'calls'
      ? (calls[symbol.name] ?? [])
      : Object.keys(calls).filter((name) => calls[name]?.includes(symbol.name));
  return answer(
    symbol,
    names.map((name) => ref(name)),
  );
}

const signal = new AbortController().signal;

describe('map', () => {
  it('draws both sides once each, up to two calls', async () => {
    const map = await neighbourhood(ref('load'), ask, signal);
    assert.deepEqual(
      map.nodes.map((node) => [node.symbol.name, node.level]),
      [
        ['load', 0],
        ['main', -1],
        ['parse', -2],
      ],
    );
    assert.deepEqual(
      map.edges.map(
        ({ from, to }) => `${map.nodes[from]?.symbol.name}>${map.nodes[to]?.symbol.name}`,
      ),
      ['main>load', 'parse>main', 'load>parse'],
    );
  });

  it('bounds its size and says what was left out', async () => {
    const many = Array.from({ length: MAP_COLUMN + 3 }, (_, index) => ref(`f${index}`, index + 2));
    let asked = 0;
    const map = await neighbourhood(
      ref('hub'),
      async (direction, symbol) => {
        asked++;
        return answer(symbol, direction === 'callers' && symbol.name === 'hub' ? many : []);
      },
      signal,
    );
    assert.equal(map.nodes.length, MAP_COLUMN + 1);
    assert.equal(map.leftOut.hidden, 3);
    assert.equal(map.leftOut.notExpanded, MAP_COLUMN - MAP_EXPANDED);
    assert.equal(asked, MAP_EXPANDED + 2);
  });

  it('stops when cancelled', async () => {
    const stopped = new AbortController();
    stopped.abort();
    await assert.rejects(neighbourhood(ref('load'), ask, stopped.signal), CommandFailure);
  });

  it('reads a path', () => {
    const path = parsePath(
      JSON.stringify({
        graph: { commit: 'c'.repeat(40), behind: null, changedFiles: 0 },
        found: true,
        missing: [],
        steps: [
          { ...ref('main'), at: null },
          { ...ref('load'), at: { file: 'a.ts', line: 3 } },
        ],
        truncated: false,
      }),
    );
    assert.equal(path.steps[1]?.at?.line, 3);
    assert.deepEqual(pathMap(path.steps).edges, [{ from: 0, to: 1 }]);
  });

  it('writes a page that loads nothing and escapes every text', () => {
    const hostile = '<img src=x onerror="a()">';
    const page: Page = {
      title: hostile,
      language: 'en',
      notes: [hostile],
      drawingLabel: hostile,
      listTitle: hostile,
      nodes: [{ label: hostile, detail: hostile, relations: hostile, level: 0, centre: true }],
      edges: [],
    };
    const html = renderPage(page, 'N0NCE');
    assert.ok(!html.includes('<img'));
    assert.match(html, /default-src 'none'; style-src 'nonce-N0NCE'; script-src 'nonce-N0NCE'"/);
    const plain = renderPage(
      { ...page, title: 't', notes: [], drawingLabel: 'd', listTitle: 'l', nodes: [] },
      'N0NCE',
    );
    for (const markup of [plain, html.replaceAll(/src=x onerror=/g, '')]) {
      assert.doesNotMatch(markup, / style=| on[a-z]+=|https?:\/\//);
    }
    assert.equal(html.match(/<script/g)?.length, 1);
    assert.match(html, /tabindex="0" role="button"/);
    assert.match(html, /<button type="button" data-index="0">/);
  });
});
