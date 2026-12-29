import type {
  CallMap,
  ChainDirection,
  MapEdge,
  Neighbourhood,
  PathStep,
  QueryAnswer,
  SymbolRef,
} from '../types';
import { expand, sameSymbol, TOP_LEVEL } from './chain.js';
import { limiter } from './limit.js';

/** Calls followed from the centre in each direction. */
export const MAP_DEPTH = 2;
/** Most functions drawn in one column. */
export const MAP_COLUMN = 12;
/** Most functions of a column whose next step is asked. */
export const MAP_EXPANDED = 8;

const AT_ONCE = 2;

/**
 * The callers and callees around a function, bounded in depth and size.
 *
 * @param centre - The function.
 * @param ask - Asks `callers` or `calls` about a function.
 * @param signal - Stops asking.
 * @returns The functions, the calls between them and what was left out.
 * @throws What `ask` throws.
 */
export async function neighbourhood(
  centre: SymbolRef,
  ask: (direction: ChainDirection, symbol: SymbolRef) => Promise<QueryAnswer>,
  signal: AbortSignal,
): Promise<Neighbourhood> {
  const nodes = [{ symbol: centre, level: 0 }];
  const edges = new Map<string, MapEdge>();
  const leftOut = { hidden: 0, notExpanded: 0, omitted: 0, unresolved: 0, truncated: false };
  const turn = limiter(AT_ONCE);
  for (const direction of ['callers', 'calls'] as const) {
    const side = direction === 'callers' ? -1 : 1;
    let column = [0];
    for (let depth = 1; depth <= MAP_DEPTH && column.length; depth++) {
      const askable = column.filter((index) => nodes[index]?.symbol.name !== TOP_LEVEL);
      const asked = askable.slice(0, MAP_EXPANDED);
      leftOut.notExpanded += askable.length - asked.length;
      const answers = await Promise.all(
        asked.map((index) => {
          const { symbol } = nodes[index] as (typeof nodes)[number];
          return turn(async () => ({ index, symbol, found: await ask(direction, symbol) }), signal);
        }),
      );
      const next: number[] = [];
      for (const { index, symbol, found } of answers) {
        const step = expand(found, direction, [symbol]);
        leftOut.omitted += step.omitted;
        leftOut.unresolved += step.unresolved;
        leftOut.truncated ||= step.truncated;
        for (const { symbol: other } of step.steps) {
          let at = nodes.findIndex((node) => sameSymbol(node.symbol, other));
          if (at < 0) {
            if (next.length >= MAP_COLUMN) {
              leftOut.hidden++;
              continue;
            }
            at = nodes.push({ symbol: other, level: side * depth }) - 1;
            next.push(at);
          }
          const edge = side < 0 ? { from: at, to: index } : { from: index, to: at };
          edges.set(`${edge.from} ${edge.to}`, edge);
        }
      }
      column = next;
    }
  }
  return { nodes, edges: [...edges.values()], leftOut };
}

/**
 * A path as a drawing: one column for each step.
 *
 * @param steps - The path, from start to end.
 * @returns The functions and the calls between them.
 */
export function pathMap(steps: PathStep[]): CallMap {
  return {
    nodes: steps.map(({ name, owner, file, line }, level) => ({
      symbol: { name, owner, file, line },
      level,
    })),
    edges: steps.slice(1).map((_step, index) => ({ from: index, to: index + 1 })),
  };
}
