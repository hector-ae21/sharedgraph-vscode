import type { GraphState, Location, SymbolRef } from './answers.js';

/** One function of a path, with where the step before calls it. */
export interface PathStep extends SymbolRef {
  /** Where the previous step calls this one, or `null` for the first. */
  at: Location | null;
}

/** The parts of an answer of `path` that are shown. */
export interface PathAnswer {
  /** The graph behind the answer. */
  graph: GraphState;
  /** Whether a path was found. */
  found: boolean;
  /** Ends of the question that match no definition. */
  missing: string[];
  /** The path, from start to end. */
  steps: PathStep[];
  /** Whether the search stopped at its bound. */
  truncated: boolean;
}

/** A function of a drawing of calls. */
export interface MapNode {
  /** The function. */
  symbol: SymbolRef;
  /** Column: calls from the centre, negative towards callers. */
  level: number;
}

/** A call between two functions of a drawing, by their indexes. */
export interface MapEdge {
  /** The caller. */
  from: number;
  /** The called function. */
  to: number;
}

/** What a neighbourhood does not show. */
export interface LeftOut {
  /** Functions found and not drawn for lack of room. */
  hidden: number;
  /** Functions drawn whose next step was not asked. */
  notExpanded: number;
  /** Results the command left out of its lists. */
  omitted: number;
  /** Calls that could not be assigned to one definition. */
  unresolved: number;
  /** Whether a search stopped at its bound. */
  truncated: boolean;
}

/** The functions around one, or the functions of a path. */
export interface CallMap {
  /** The functions. */
  nodes: MapNode[];
  /** The calls between them. */
  edges: MapEdge[];
}

/** A neighbourhood and what was left out of it. */
export interface Neighbourhood extends CallMap {
  /** What is missing. */
  leftOut: LeftOut;
}

/** A drawing ready to be written as a page, with every text already translated. */
export interface Page {
  /** Heading. */
  title: string;
  /** Language of the texts. */
  language: string;
  /** Sentences under the heading. */
  notes: string[];
  /** Name of the drawing for screen readers. */
  drawingLabel: string;
  /** Heading of the text list. */
  listTitle: string;
  /** The functions, with the text of each. */
  nodes: {
    /** Name shown. */
    label: string;
    /** File and line. */
    detail: string;
    /** What the text list says after them. */
    relations: string;
    /** Column of the drawing. */
    level: number;
    /** Whether the function is the one asked about. */
    centre: boolean;
  }[];
  /** The calls, by indexes of `nodes`. */
  edges: MapEdge[];
}
