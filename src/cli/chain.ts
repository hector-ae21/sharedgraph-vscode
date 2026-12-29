import type { ChainDirection, ChainExpansion, ChainStep, QueryAnswer, SymbolRef } from '../types';

/** Name the command gives to code outside every function. */
export const TOP_LEVEL = '(top level)';

/**
 * How a definition is asked about, so that others with its name are left out.
 *
 * @param symbol - The definition.
 * @returns `Owner.name@file`, or `name@file`.
 */
export function symbolQuery(symbol: Pick<SymbolRef, 'name' | 'owner' | 'file'>): string {
  const name = symbol.owner ? `${symbol.owner}.${symbol.name}` : symbol.name;
  return `${name}@${symbol.file}`;
}

/**
 * Whether two references are the same function.
 *
 * @param a - One reference.
 * @param b - The other.
 */
export function sameSymbol(a: SymbolRef, b: SymbolRef): boolean {
  return a.file === b.file && a.line === b.line && a.name === b.name && a.owner === b.owner;
}

/**
 * The definition of an answer that a reference names.
 *
 * @param answer - The answer to the question about the reference.
 * @param symbol - The reference.
 * @returns Its index in `targets`, or `null` when none or several could be it.
 */
export function targetOf(answer: QueryAnswer, symbol: SymbolRef): number | null {
  const exact = answer.targets.findIndex((target) => sameSymbol(target, symbol));
  if (exact >= 0) return exact;
  const near = answer.targets.flatMap((target, index) =>
    target.file === symbol.file && target.name === symbol.name ? [index] : [],
  );
  return near.length === 1 ? (near[0] as number) : null;
}

/**
 * The next step of a chain.
 *
 * @param answer - The answer of `callers` or `calls` about the last function.
 * @param direction - Which of the two was asked.
 * @param above - The chain so far, from its start to the last function.
 * @returns The functions one call further, with those already in the chain marked.
 */
export function expand(
  answer: QueryAnswer,
  direction: ChainDirection,
  above: readonly SymbolRef[],
): ChainExpansion {
  const last = above.at(-1);
  const target = last ? targetOf(answer, last) : null;
  const steps: ChainStep[] = answer.results
    .filter((result) => result.target === target)
    .map(({ name, owner, file, line, at }) => {
      const symbol = { name, owner, file, line };
      return {
        symbol,
        open: direction === 'callers' ? at : { file, line },
        cycle: above.some((other) => sameSymbol(other, symbol)),
      };
    });
  return {
    steps,
    unresolved: answer.unresolved.length,
    omitted: answer.omittedResults,
    truncated: answer.truncated,
  };
}

/**
 * The number of callers of a definition, only when it cannot be that of another
 * one: a single definition matched, it is the one asked about, no call was left
 * unassigned and nothing was left out.
 *
 * @param answer - The answer of `callers`.
 * @param file - File of the definition, relative to the project root.
 * @param first - First line of the definition, starting at 1.
 * @param last - Line of its name.
 * @returns The number, or `null` when it may be wrong.
 */
export function callerCount(
  answer: QueryAnswer,
  file: string,
  first: number,
  last: number,
): number | null {
  const [target] = answer.targets;
  const exact =
    answer.found &&
    answer.targets.length === 1 &&
    answer.omittedTargets === 0 &&
    target?.file === file &&
    target.line >= first &&
    target.line <= last &&
    answer.unresolved.length === 0 &&
    answer.omittedResults === 0 &&
    !answer.truncated;
  return exact ? answer.results.length : null;
}
