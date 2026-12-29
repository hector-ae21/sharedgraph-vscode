import * as vscode from 'vscode';
import { expand, symbolQuery, TOP_LEVEL } from '../cli/chain.js';
import type { Client } from '../cli/client.js';
import { CommandFailure } from '../cli/failure.js';
import { projectRoot } from '../cli/paths.js';
import { symbolLabel } from '../cli/results.js';
import type { ChainDirection, ChainExpansion, ChainNode, SymbolRef } from '../types';
import { shown } from './label.js';
import { describeFailure } from './messages.js';
import { pickTarget, symbolAtCursor, tellNotFound, withProgress } from './query.js';

interface Start {
  symbol: SymbolRef;
  cwd: string;
  root: string;
}

/** The call chain view: a tree that asks one step at a time. */
export class ChainTree implements vscode.TreeDataProvider<ChainNode>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly view: vscode.TreeView<ChainNode>;
  private readonly loaded = new Map<ChainNode, Promise<ChainNode[]>>();
  private direction: ChainDirection = 'callers';
  private start: Start | undefined;
  private first: ChainNode | undefined;
  private running = new AbortController();

  constructor(private readonly client: Client) {
    this.view = vscode.window.createTreeView('sharedgraph.chain', { treeDataProvider: this });
  }

  /** Asks which definition the symbol under the cursor is and starts a chain there. */
  async ask(): Promise<void> {
    const asked = symbolAtCursor();
    if (!asked) return;
    const { folder, symbol } = asked;
    const cwd = folder.uri.fsPath;
    try {
      const answer = await withProgress(symbol, (signal) =>
        this.client.query('callers', cwd, symbol, false, signal),
      );
      if (!answer.found) {
        tellNotFound(symbol);
        return;
      }
      const chosen = await pickTarget(answer);
      if (chosen === undefined) return;
      const target = answer.targets[chosen ?? 0];
      if (target) await this.show(cwd, target);
    } catch (error) {
      if (!(error instanceof CommandFailure)) throw error;
      void vscode.window.showWarningMessage(
        describeFailure(error.kind, error.message, error.detail),
      );
    }
  }

  /**
   * Starts a chain at a definition and shows the view.
   *
   * @param cwd - A folder of the project.
   * @param symbol - The definition.
   */
  async show(cwd: string, symbol: SymbolRef): Promise<void> {
    this.start = { cwd, symbol, root: await projectRoot(cwd) };
    this.reload();
    await vscode.commands.executeCommand('sharedgraph.chain.focus');
  }

  /**
   * Changes which way the chain is followed.
   *
   * @param direction - Towards callers or callees.
   */
  async turn(direction: ChainDirection): Promise<void> {
    this.direction = direction;
    await vscode.commands.executeCommand('setContext', 'sharedgraph.chainDirection', direction);
    this.reload();
  }

  /** The folder and root of the chain that is shown. */
  place(): { cwd: string; root: string } | undefined {
    return this.start && { cwd: this.start.cwd, root: this.start.root };
  }

  /** Forgets what was asked, so that the chain is read again. */
  reload(): void {
    this.running.abort();
    this.running = new AbortController();
    this.loaded.clear();
    this.first = this.start && {
      kind: 'function',
      symbol: this.start.symbol,
      open: { file: this.start.symbol.file, line: this.start.symbol.line },
      cycle: false,
      parent: undefined,
    };
    this.view.description =
      this.direction === 'callers' ? vscode.l10n.t('Callers') : vscode.l10n.t('Callees');
    this.changed.fire();
  }

  getChildren(node?: ChainNode): Promise<ChainNode[]> {
    if (!node) return Promise.resolve(this.first ? [this.first] : []);
    if (node.kind !== 'function' || !expandable(node)) return Promise.resolve([]);
    let found = this.loaded.get(node);
    if (!found) {
      found = this.follow(node);
      this.loaded.set(node, found);
    }
    return found;
  }

  getTreeItem(node: ChainNode): vscode.TreeItem {
    if (node.kind === 'note') {
      const item = new vscode.TreeItem(node.text);
      item.iconPath = new vscode.ThemeIcon('info');
      item.tooltip = node.text;
      return item;
    }
    const state = !expandable(node)
      ? vscode.TreeItemCollapsibleState.None
      : node.parent
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.Expanded;
    const item = new vscode.TreeItem(shown(symbolLabel(node.symbol)), state);
    const place = `${node.open.file}:${node.open.line}`;
    item.description = node.cycle ? `${vscode.l10n.t('cycle')}, ${place}` : place;
    item.tooltip = node.cycle
      ? vscode.l10n.t('This function is already above in the chain.')
      : place;
    item.iconPath = new vscode.ThemeIcon(node.cycle ? 'refresh' : 'symbol-method');
    item.contextValue = 'function';
    item.command = {
      command: 'sharedgraph.openResult',
      title: vscode.l10n.t('Open'),
      arguments: [node.open.file, node.open.line, this.start?.root],
    };
    return item;
  }

  dispose(): void {
    this.running.abort();
    this.view.dispose();
    this.changed.dispose();
  }

  private async follow(node: ChainNode & { kind: 'function' }): Promise<ChainNode[]> {
    const start = this.start;
    if (!start) return [];
    const above: SymbolRef[] = [];
    for (let at: ChainNode | undefined = node; at?.kind === 'function'; at = at.parent) {
      above.unshift(at.symbol);
    }
    const direction = this.direction;
    try {
      const answer = await this.client.query(
        direction,
        start.cwd,
        symbolQuery(node.symbol),
        false,
        this.running.signal,
      );
      const step = expand(answer, direction, above);
      return [
        ...step.steps.map((found) => ({ kind: 'function' as const, ...found, parent: node })),
        ...notes(step, direction),
      ];
    } catch (error) {
      if (!(error instanceof CommandFailure)) throw error;
      this.loaded.delete(node);
      if (error.kind === 'cancelled') return [];
      return [note(describeFailure(error.kind, error.message, error.detail))];
    }
  }
}

function expandable(node: ChainNode & { kind: 'function' }): boolean {
  return !node.cycle && node.symbol.name !== TOP_LEVEL;
}

function note(text: string): ChainNode {
  return { kind: 'note', text };
}

function notes(step: ChainExpansion, direction: ChainDirection): ChainNode[] {
  const found: ChainNode[] = [];
  if (!step.steps.length) {
    found.push(
      note(
        direction === 'callers'
          ? vscode.l10n.t('No callers found.')
          : vscode.l10n.t('No callees found.'),
      ),
    );
  }
  if (step.unresolved) {
    found.push(note(vscode.l10n.t('Calls that could not be assigned: {0}.', step.unresolved)));
  }
  if (step.omitted) found.push(note(vscode.l10n.t('Results left out: {0}.', step.omitted)));
  if (step.truncated) {
    found.push(note(vscode.l10n.t('The search stopped at its bound; the answer is partial.')));
  }
  return found;
}
