import * as vscode from 'vscode';
import { TOP_LEVEL } from '../cli/chain.js';

/**
 * A label of the command in the words of the user: the one for code outside
 * every function is translated, names are kept.
 *
 * @param label - A label of an answer.
 * @returns The label to show.
 */
export function shown(label: string): string {
  return label === TOP_LEVEL ? vscode.l10n.t('(top level)') : label;
}
