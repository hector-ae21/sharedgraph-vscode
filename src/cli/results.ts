import type { CallResult, FileGroup, QueryAnswer, ResultEntry, SymbolRef } from '../types';

/**
 * A function or type with the class that holds it.
 *
 * @param symbol - The symbol.
 * @returns `Owner.name`, or `name`.
 */
export function symbolLabel(symbol: Pick<SymbolRef, 'name' | 'owner'>): string {
  return symbol.owner ? `${symbol.owner}.${symbol.name}` : symbol.name;
}

/**
 * The lines of an answer, grouped by file. Callers open where the call is
 * written; callees open at their definition.
 *
 * @param answer - The answer.
 * @param target - Index of the definition to keep, or `null` for all of them.
 * Unresolved calls belong to no definition and are always kept.
 * @returns The files in order, each with its entries by line.
 */
export function groupByFile(answer: QueryAnswer, target: number | null): FileGroup[] {
  const own = (result: CallResult): boolean => target === null || result.target === target;
  const entries: ResultEntry[] = [
    ...answer.results.filter(own).map((result) => entry(answer, result, 'call')),
    ...answer.tests.filter(own).map((result) => entry(answer, result, 'test')),
    ...answer.unresolved.map((call) => ({
      kind: 'unresolved' as const,
      label: call.name,
      file: call.file,
      line: call.line,
      depth: 1,
      via: null,
      calledAt: null,
      callee: call.callee,
    })),
  ];
  const files = new Map<string, ResultEntry[]>();
  for (const found of entries) {
    const group = files.get(found.file);
    if (group) group.push(found);
    else files.set(found.file, [found]);
  }
  return [...files]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, group]) => ({ file, entries: group.sort((a, b) => a.line - b.line) }));
}

function entry(answer: QueryAnswer, result: CallResult, kind: 'call' | 'test'): ResultEntry {
  const callee = answer.kind === 'calls';
  return {
    kind,
    label: symbolLabel(result),
    file: callee ? result.file : result.at.file,
    line: callee ? result.line : result.at.line,
    depth: result.depth,
    via: result.via,
    calledAt: callee ? `${result.at.file}:${result.at.line}` : null,
    callee: null,
  };
}
