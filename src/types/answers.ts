/** A function or type as `sharedgraph --json` writes it. */
export interface SymbolRef {
  /** Bare name, or `(top level)` for code outside every function. */
  name: string;
  /** Class that holds it, or `null`. */
  owner: string | null;
  /** File, relative to the project root. */
  file: string;
  /** Line, starting at 1. */
  line: number;
}

/** A place in a file of the project. */
export interface Location {
  /** File, relative to the project root. */
  file: string;
  /** Line, starting at 1. */
  line: number;
}

/** A caller or a callee. */
export interface CallResult extends SymbolRef {
  /** Index in `targets` of the definition the query started from. */
  target: number;
  /** Where the call is written. */
  at: Location;
  /** Number of calls from the target, starting at 1. */
  depth: number;
  /** Function in between, when `depth` is above 1. */
  via: string | null;
}

/** A call that could not be assigned to one definition. */
export interface UnresolvedCall extends Location {
  /** Name that is called. */
  callee: string;
  /** Function that holds the call. */
  name: string;
}

/** The graph behind an answer. */
export interface GraphState {
  /** Commit the graph was built from. */
  commit: string;
  /** Commits between the graph and `HEAD`, or `null` when unknown. */
  behind: number | null;
}

/** The queries the extension asks. */
export type QueryKind = 'callers' | 'calls' | 'impact';

/** The parts of an answer of `callers`, `calls` or `impact` that are shown. */
export interface QueryAnswer {
  /** Which query was asked. */
  kind: QueryKind;
  /** The graph behind the answer. */
  graph: GraphState;
  /** Whether a definition matched. */
  found: boolean;
  /** The definitions that matched. */
  targets: SymbolRef[];
  /** Callers or callees; for `impact`, the callers outside tests. */
  results: CallResult[];
  /** Callers in tests, only for `impact`. */
  tests: CallResult[];
  /** Calls that could not be assigned. */
  unresolved: UnresolvedCall[];
  /** Definitions that matched and are not listed. */
  omittedTargets: number;
  /** Results left out of the lists. */
  omittedResults: number;
  /** Whether the search stopped at its bound. */
  truncated: boolean;
}

/** The graph a project has on this computer, as `status` tells it. */
export interface StatusGraph extends GraphState {
  /** Branch of the graph. */
  branch: string;
  /** When it was built, as an ISO 8601 date. */
  builtAt: string;
  /** Functions, types and files in the graph. */
  nodes: number;
  /** Relations in the graph. */
  edges: number;
  /** Whether `HEAD` moved past the graph. */
  outdated: boolean;
}

/** The parts of an answer of `status` that are shown. */
export interface StatusAnswer {
  /** Identity of the project, such as `github.com/owner/name`. */
  project: string;
  /** Commit of the checkout. */
  head: string;
  /** The graph on this computer, or `null`. */
  graph: StatusGraph | null;
  /** Address of the store, or `null` when none was found. */
  store: string | null;
}
