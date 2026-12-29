import type {
  CallResult,
  GraphState,
  PathAnswer,
  QueryAnswer,
  QueryKind,
  StatusAnswer,
  SymbolRef,
  UnresolvedCall,
} from '../types';
import { CommandFailure } from './failure.js';

/**
 * Reads the JSON a command printed. An answer that carries an error becomes a
 * failure with its code and hint.
 *
 * @param text - Standard output of the command.
 * @returns The answer.
 * @throws A `CommandFailure`: `command` or `invalid`.
 */
export function parseOutput(text: string): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new CommandFailure('invalid');
  }
  const answer = record(data);
  if (answer['error'] !== undefined) {
    const error = record(answer['error']);
    throw new CommandFailure('command', string(error['message']), {
      code: string(error['code']),
      hint: string(error['hint']),
    });
  }
  return answer;
}

/**
 * The answer of `status --json`.
 *
 * @param text - Standard output of the command.
 * @returns The parts that are shown.
 * @throws A `CommandFailure`.
 */
export function parseStatus(text: string): StatusAnswer {
  const answer = parseOutput(text);
  const store = record(answer['store'])['url'];
  let graph: StatusAnswer['graph'] = null;
  if (answer['graph'] !== null) {
    const found = record(answer['graph']);
    const counts = record(found['counts']);
    graph = {
      ...graphState(found),
      branch: string(found['branch']),
      builtAt: string(found['builtAt']),
      nodes: number(counts['nodes']),
      edges: number(counts['edges']),
      outdated: boolean(found['outdated']),
    };
  }
  return {
    project: string(record(answer['project'])['key']),
    head: string(answer['head']),
    graph,
    store: store === null ? null : string(store),
  };
}

/**
 * The answer of `callers`, `calls` or `impact` with `--json`.
 *
 * @param kind - The query that was asked.
 * @param text - Standard output of the command.
 * @returns The parts that are shown, with the same shape for the three queries.
 * @throws A `CommandFailure`.
 */
export function parseAnswer(kind: QueryKind, text: string): QueryAnswer {
  const answer = parseOutput(text);
  const impact = kind === 'impact';
  const omitted = record(answer['omitted']);
  const left = impact
    ? number(omitted['callers']) + number(omitted['tests'])
    : number(omitted['results']);
  return {
    kind,
    graph: graphState(record(answer['graph'])),
    found: boolean(answer['found']),
    targets: list(answer['targets'], symbol),
    results: list(answer[impact ? 'callers' : 'results'], call),
    tests: impact ? list(answer['tests'], call) : [],
    unresolved: list(answer['unresolved'], unresolved),
    omittedTargets: number(omitted['targets']),
    omittedResults: left,
    truncated: boolean(answer['truncated']),
  };
}

/**
 * The answer of `path --json`.
 *
 * @param text - Standard output of the command.
 * @returns The parts that are shown.
 * @throws A `CommandFailure`.
 */
export function parsePath(text: string): PathAnswer {
  const answer = parseOutput(text);
  return {
    graph: graphState(record(answer['graph'])),
    found: boolean(answer['found']),
    missing: list(answer['missing'], string),
    steps: list(answer['steps'], (value) => {
      const at = record(value)['at'];
      const place = at === null ? null : record(at);
      return {
        ...symbol(value),
        at: place && { file: string(place['file']), line: number(place['line']) },
      };
    }),
    truncated: boolean(answer['truncated']),
  };
}

function graphState(value: Record<string, unknown>): GraphState {
  const behind = value['behind'];
  return { commit: string(value['commit']), behind: behind === null ? null : number(behind) };
}

function symbol(value: unknown): SymbolRef {
  const found = record(value);
  const owner = found['owner'];
  return {
    name: string(found['name']),
    owner: owner === null ? null : string(owner),
    file: string(found['file']),
    line: number(found['line']),
  };
}

function call(value: unknown): CallResult {
  const found = record(value);
  const at = record(found['at']);
  const via = found['via'];
  return {
    ...symbol(value),
    target: number(found['target']),
    at: { file: string(at['file']), line: number(at['line']) },
    depth: number(found['depth']),
    via: via === null ? null : string(via),
  };
}

function unresolved(value: unknown): UnresolvedCall {
  const found = record(value);
  return {
    callee: string(found['callee']),
    name: string(found['name']),
    file: string(found['file']),
    line: number(found['line']),
  };
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new CommandFailure('invalid');
  }
  return value as Record<string, unknown>;
}

function list<T>(value: unknown, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new CommandFailure('invalid');
  return value.map(read);
}

function string(value: unknown): string {
  if (typeof value !== 'string') throw new CommandFailure('invalid');
  return value;
}

function number(value: unknown): number {
  if (typeof value !== 'number') throw new CommandFailure('invalid');
  return value;
}

function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new CommandFailure('invalid');
  return value;
}
