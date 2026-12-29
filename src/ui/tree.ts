import * as vscode from 'vscode';
import type { FileGroup, ResultEntry } from '../types';
import { shown } from './label.js';

/** What the results view shows. */
export class ResultsTree implements vscode.TreeDataProvider<FileGroup | ResultEntry> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private groups: FileGroup[] = [];

  /** The files shown. */
  files(): readonly FileGroup[] {
    return this.groups;
  }

  /**
   * Replaces the results.
   *
   * @param groups - The files and their entries.
   */
  show(groups: FileGroup[]): void {
    this.groups = groups;
    this.changed.fire();
  }

  getChildren(node?: FileGroup | ResultEntry): (FileGroup | ResultEntry)[] {
    if (!node) return this.groups;
    return 'entries' in node ? node.entries : [];
  }

  getTreeItem(node: FileGroup | ResultEntry): vscode.TreeItem {
    if ('entries' in node) {
      const item = new vscode.TreeItem(node.file, vscode.TreeItemCollapsibleState.Expanded);
      item.iconPath = vscode.ThemeIcon.File;
      item.description = String(node.entries.length);
      return item;
    }
    const item = new vscode.TreeItem(shown(node.label));
    item.description = description(node);
    item.tooltip = `${node.file}:${node.line}`;
    item.iconPath = new vscode.ThemeIcon(
      node.kind === 'test' ? 'beaker' : node.kind === 'unresolved' ? 'question' : 'symbol-method',
    );
    item.command = {
      command: 'sharedgraph.openResult',
      title: vscode.l10n.t('Open'),
      arguments: [node.file, node.line],
    };
    return item;
  }
}

function description(entry: ResultEntry): string {
  const parts = [vscode.l10n.t('line {0}', entry.line)];
  if (entry.kind === 'test') parts.push(vscode.l10n.t('test'));
  if (entry.callee) parts.push(vscode.l10n.t('unresolved call to {0}', entry.callee));
  if (entry.depth > 1) parts.push(vscode.l10n.t('{0} steps', entry.depth));
  if (entry.via) parts.push(vscode.l10n.t('via {0}', shown(entry.via)));
  if (entry.calledAt) parts.push(vscode.l10n.t('called at {0}', entry.calledAt));
  return parts.join(', ');
}
