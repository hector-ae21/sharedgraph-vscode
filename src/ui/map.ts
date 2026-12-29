import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { symbolQuery } from '../cli/chain.js';
import type { Client } from '../cli/client.js';
import { CommandFailure } from '../cli/failure.js';
import { MAP_DEPTH, neighbourhood, pathMap } from '../cli/neighbourhood.js';
import { renderPage } from '../cli/page.js';
import { projectRoot } from '../cli/paths.js';
import { symbolLabel } from '../cli/results.js';
import type { CallMap, ChainNode, LeftOut, Page, PathAnswer, SymbolRef } from '../types';
import { activeFolder } from './folder.js';
import { shown as translated } from './label.js';
import { describeFailure } from './messages.js';
import { openLocation, pickTarget, symbolAtCursor, tellNotFound, withProgress } from './query.js';

const MAX_NAME = 200;
const CONTROL = /\p{C}/u;

interface Shown {
  page: Page;
  map: CallMap;
  root: string;
}

/** The webview that draws the functions around one, or a path between two. */
export class MapPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private shown: Shown | undefined;

  constructor(private readonly client: Client) {}

  /** What the webview shows, when it is open. */
  page(): Page | undefined {
    return this.panel ? this.shown?.page : undefined;
  }

  /**
   * Draws the callers and callees of a function of the chain view, or of the
   * symbol under the cursor.
   *
   * @param node - The line of the chain view the command was run on.
   * @param from - The folder and root of that chain.
   */
  async around(node?: ChainNode, from?: { cwd: string; root: string }): Promise<void> {
    if (node?.kind === 'function' && from) {
      await this.run(symbolLabel(node.symbol), (signal) =>
        this.draw(from.cwd, from.root, node.symbol, signal),
      );
      return;
    }
    const asked = symbolAtCursor();
    if (!asked) return;
    const { folder, symbol } = asked;
    const cwd = folder.uri.fsPath;
    await this.run(symbol, async (signal) => {
      const answer = await this.client.query('callers', cwd, symbol, false, signal);
      if (!answer.found) {
        tellNotFound(symbol);
        return;
      }
      const chosen = await pickTarget(answer);
      const target = chosen === undefined ? undefined : answer.targets[chosen ?? 0];
      if (target) await this.draw(cwd, await projectRoot(cwd), target, signal);
    });
  }

  /**
   * Draws the shortest path of calls between two functions, asking for them
   * when they are not given.
   *
   * @param from - Start, as `name`, `Class.name` or `name@file`.
   * @param to - End, written the same way.
   */
  async path(from?: string, to?: string): Promise<void> {
    const folder = activeFolder();
    if (!folder) return;
    const editor = vscode.window.activeTextEditor;
    const range = editor?.document.getWordRangeAtPosition(editor.selection.active);
    const word = range ? editor?.document.getText(range) : undefined;
    const start = from ?? (await askName(vscode.l10n.t('Path from which function?'), word));
    if (!start) return;
    const end = to ?? (await askName(vscode.l10n.t('Path to which function?')));
    if (!end) return;
    const cwd = folder.uri.fsPath;
    const title = vscode.l10n.t('Path from {0} to {1}', start, end);
    await this.run(start, async (signal) => {
      const answer = await this.client.path(cwd, start, end, signal);
      this.show({
        page: pathPage(title, answer),
        map: pathMap(answer.steps),
        root: await projectRoot(cwd),
      });
    });
  }

  /**
   * Opens the file of a function of the drawing.
   *
   * @param index - Position of the function in the drawing.
   */
  async open(index: unknown): Promise<void> {
    const shown = this.shown;
    const node = typeof index === 'number' ? shown?.map.nodes[index] : undefined;
    if (!shown || !node) return;
    await openLocation(shown.root, node.symbol.file, node.symbol.line, vscode.ViewColumn.One);
  }

  dispose(): void {
    this.panel?.dispose();
  }

  private async run(symbol: string, task: (signal: AbortSignal) => Promise<void>): Promise<void> {
    try {
      await withProgress(symbol, task);
    } catch (error) {
      if (!(error instanceof CommandFailure)) throw error;
      if (error.kind === 'cancelled') return;
      void vscode.window.showWarningMessage(
        describeFailure(error.kind, error.message, error.detail),
      );
    }
  }

  private async draw(
    cwd: string,
    root: string,
    centre: SymbolRef,
    signal: AbortSignal,
  ): Promise<void> {
    const map = await neighbourhood(
      centre,
      (direction, symbol) => this.client.query(direction, cwd, symbolQuery(symbol), false, signal),
      signal,
    );
    const title = vscode.l10n.t('Around {0}', translated(symbolLabel(centre)));
    this.show({ page: page(title, map, notes(map.leftOut), 0), map, root });
  }

  private show(shown: Shown): void {
    this.shown = shown;
    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        'sharedgraph.map',
        'Sharedgraph',
        vscode.ViewColumn.Beside,
        { enableScripts: true, localResourceRoots: [] },
      );
      this.panel.onDidDispose(() => (this.panel = undefined));
      this.panel.webview.onDidReceiveMessage((message: { open?: unknown } | undefined) =>
        this.open(message?.open),
      );
    }
    this.panel.title = shown.page.title;
    this.panel.webview.html = renderPage(shown.page, randomBytes(16).toString('base64'));
    this.panel.reveal(undefined, true);
  }
}

function askName(prompt: string, value = ''): Thenable<string | undefined> {
  return vscode.window.showInputBox({
    prompt,
    value,
    placeHolder: vscode.l10n.t('name, Class.name or name@file'),
    validateInput: (text) =>
      !text.trim() || text.length > MAX_NAME || CONTROL.test(text)
        ? vscode.l10n.t('Write the name of a function.')
        : undefined,
  });
}

function pathPage(title: string, answer: PathAnswer): Page {
  const found: string[] = answer.missing.map((name) =>
    vscode.l10n.t(
      '{0} is not in the graph. It may be newer than the graph; search the files instead.',
      name,
    ),
  );
  if (!answer.found && !answer.missing.length) found.push(vscode.l10n.t('No path was found.'));
  if (answer.found) {
    found.push(vscode.l10n.t('The shortest path. Calls that cannot be assigned are not followed.'));
  }
  if (answer.truncated) {
    found.push(vscode.l10n.t('The search stopped at its bound; the answer is partial.'));
  }
  const map = pathMap(answer.steps);
  return page(title, map, found, undefined, (index) => {
    const at = answer.steps[index]?.at;
    return at ? vscode.l10n.t('called at {0}', `${at.file}:${at.line}`) : '';
  });
}

function notes(left: LeftOut): string[] {
  const found = [vscode.l10n.t('Up to {0} calls in each direction.', MAP_DEPTH)];
  if (left.hidden) {
    found.push(vscode.l10n.t('Functions not drawn for lack of room: {0}.', left.hidden));
  }
  if (left.notExpanded) {
    found.push(vscode.l10n.t('Functions whose next step was not asked: {0}.', left.notExpanded));
  }
  if (left.omitted) found.push(vscode.l10n.t('Results left out: {0}.', left.omitted));
  if (left.unresolved) {
    found.push(vscode.l10n.t('Calls that could not be assigned: {0}.', left.unresolved));
  }
  if (left.truncated) {
    found.push(vscode.l10n.t('The search stopped at its bound; the answer is partial.'));
  }
  return found;
}

function page(
  title: string,
  map: CallMap,
  found: string[],
  centre: number | undefined,
  extra: (index: number) => string = () => '',
): Page {
  const label = (index: number): string => {
    const node = map.nodes[index];
    return node ? translated(symbolLabel(node.symbol)) : '';
  };
  return {
    title,
    language: vscode.env.language,
    notes: found,
    drawingLabel: vscode.l10n.t('Drawing of the calls; the list below says the same.'),
    listTitle: vscode.l10n.t('As a list'),
    nodes: map.nodes.map((node, index) => {
      const called = map.edges.filter((edge) => edge.from === index).map((edge) => label(edge.to));
      const relations = [
        called.length ? vscode.l10n.t('Calls {0}', called.join(', ')) : '',
        extra(index),
      ];
      return {
        label: label(index),
        detail: `${node.symbol.file}:${node.symbol.line}`,
        relations: relations.filter(Boolean).join(', '),
        level: node.level,
        centre: index === centre,
      };
    }),
    edges: map.edges,
  };
}
