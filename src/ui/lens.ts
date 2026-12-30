import { relative, sep } from 'node:path';
import * as vscode from 'vscode';
import { callerCount, symbolQuery } from '../cli/chain.js';
import type { Client } from '../cli/client.js';
import { CommandFailure } from '../cli/failure.js';
import { limiter } from '../cli/limit.js';
import { projectRoot } from '../cli/paths.js';
import type { LensTarget } from '../types';
import { placeOf } from './folder.js';

const AT_ONCE = 2;
const MOST_PER_FILE = 200;
const NAME = /^[\p{L}_$][\p{L}\p{M}\p{N}_$]*$/u;

const FUNCTIONS = new Set([vscode.SymbolKind.Function, vscode.SymbolKind.Method]);
const OWNERS = new Set([
  vscode.SymbolKind.Class,
  vscode.SymbolKind.Struct,
  vscode.SymbolKind.Interface,
]);

class Lens extends vscode.CodeLens {
  constructor(
    range: vscode.Range,
    readonly target: LensTarget,
  ) {
    super(range);
  }
}

/**
 * The number of callers above each function. The editor resolves only the
 * lenses in sight, and each one is a question to the command, so few run at
 * once and answers are kept until the checkout, the graph or a file changes.
 */
export class CallerLenses implements vscode.CodeLensProvider, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this.changed.event;
  private readonly counts = new Map<string, number | null>();
  private readonly turn = limiter(AT_ONCE);

  /**
   * @param client - Asks the command.
   * @param available - Whether there is a graph to ask in a directory.
   */
  constructor(
    private readonly client: Client,
    private readonly available: (cwd: string) => boolean,
  ) {}

  /** Forgets every number and draws the lenses again. */
  clear(): void {
    this.counts.clear();
    this.changed.fire();
  }

  /** Draws the lenses again, keeping the numbers. */
  redraw(): void {
    this.changed.fire();
  }

  async provideCodeLenses(document: vscode.TextDocument): Promise<vscode.CodeLens[]> {
    const place = placeOf(document.uri);
    const enabled =
      vscode.workspace.getConfiguration('sharedgraph', document.uri).get('codeLens') === true;
    if (!enabled || !place || !this.available(place.cwd)) return [];
    const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[] | undefined>(
      'vscode.executeDocumentSymbolProvider',
      document.uri,
    );
    const root = await projectRoot(place.cwd);
    const file = relative(root, document.uri.fsPath).split(sep).join('/');
    return functions(symbols ?? [], null)
      .slice(0, MOST_PER_FILE)
      .map(
        ({ symbol, owner, name }) =>
          new Lens(symbol.selectionRange, {
            cwd: place.cwd,
            file,
            owner,
            name,
            first: symbol.range.start.line + 1,
            line: symbol.selectionRange.start.line + 1,
          }),
      );
  }

  async resolveCodeLens(
    lens: vscode.CodeLens,
    token: vscode.CancellationToken,
  ): Promise<vscode.CodeLens> {
    if (!(lens instanceof Lens)) return lens;
    const count = await this.count(lens.target, token);
    lens.command = {
      title: title(count),
      tooltip: vscode.l10n.t('Callers outside tests, from the graph. Select to see the chain.'),
      command: 'sharedgraph.openChain',
      arguments: [lens.target],
    };
    return lens;
  }

  dispose(): void {
    this.changed.dispose();
  }

  private async count(target: LensTarget, token: vscode.CancellationToken): Promise<number | null> {
    const { cwd, file, owner, name, first, line } = target;
    const key = [cwd, file, owner, name, first, line].join('\0');
    const known = this.counts.get(key);
    if (known !== undefined) return known;
    const running = new AbortController();
    const listener = token.onCancellationRequested(() => running.abort());
    try {
      const answer = await this.turn(
        () => this.client.query('callers', cwd, symbolQuery(target), false, running.signal),
        running.signal,
      );
      const count = callerCount(answer, file, first, line);
      this.counts.set(key, count);
      return count;
    } catch (error) {
      if (!(error instanceof CommandFailure)) throw error;
      return null;
    } finally {
      listener.dispose();
    }
  }
}

function title(count: number | null): string {
  if (count === null) return vscode.l10n.t('Callers');
  return count === 1 ? vscode.l10n.t('1 caller') : vscode.l10n.t('{0} callers', count);
}

function functions(
  symbols: vscode.DocumentSymbol[],
  owner: string | null,
): { symbol: vscode.DocumentSymbol; owner: string | null; name: string }[] {
  return symbols.flatMap((symbol) => {
    const name = symbol.name.replace(/\(.*$/s, '');
    const own =
      FUNCTIONS.has(symbol.kind) && NAME.test(name) && name !== 'constructor'
        ? [{ symbol, owner, name }]
        : [];
    const holder = OWNERS.has(symbol.kind) && NAME.test(name) ? name : null;
    return [...own, ...functions(symbol.children ?? [], holder)];
  });
}
