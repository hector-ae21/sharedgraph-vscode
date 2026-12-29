import type { Location, SymbolRef } from './answers.js';

/** Which way a chain of calls is followed. */
export type ChainDirection = 'callers' | 'calls';

/** One function of a chain, one call away from the one above it. */
export interface ChainStep {
  /** The function; for `(top level)`, the line is that of the call. */
  symbol: SymbolRef;
  /** Place it opens: where the call is written for a caller, the definition for a callee. */
  open: Location;
  /** Whether the function is already above in the same chain. */
  cycle: boolean;
}

/** What one step further from a function gives. */
export interface ChainExpansion {
  /** The callers or callees. */
  steps: ChainStep[];
  /** Calls that could not be assigned to one definition. */
  unresolved: number;
  /** Results left out by the command. */
  omitted: number;
  /** Whether the search stopped at its bound. */
  truncated: boolean;
}

/** One line of the call chain view. */
export type ChainNode =
  | (ChainStep & {
      kind: 'function';
      /** The line above, or `undefined` for the function the chain starts at. */
      parent: ChainNode | undefined;
    })
  | {
      kind: 'note';
      /** What could not be listed. */
      text: string;
    };

/** A function of an open file that a caller count belongs to. */
export interface LensTarget {
  /** A folder of the project. */
  cwd: string;
  /** File, relative to the project root. */
  file: string;
  /** Class that holds it, or `null`. */
  owner: string | null;
  /** Bare name. */
  name: string;
  /** First line of the definition, starting at 1. */
  first: number;
  /** Line of its name. */
  line: number;
}
