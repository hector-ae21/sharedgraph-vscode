import type { WorkspaceFolder } from 'vscode';
import type { FailureDetail, FailureKind } from './command.js';
import type { StatusAnswer } from './answers.js';
import type { ChainNode } from './chain.js';
import type { Page } from './map.js';

/** What one line of the results tree is about. */
export type EntryKind = 'call' | 'test' | 'unresolved';

/** One line of the results tree. */
export interface ResultEntry {
  /** What it is about. */
  kind: EntryKind;
  /** Function or type shown. */
  label: string;
  /** File it opens, relative to the project root. */
  file: string;
  /** Line it opens, starting at 1. */
  line: number;
  /** Number of calls from the target. */
  depth: number;
  /** Function in between, when there is one. */
  via: string | null;
  /** Where the call is written, for a callee. */
  calledAt: string | null;
  /** Name that is called, for an unresolved call. */
  callee: string | null;
}

/** The entries of one file. */
export interface FileGroup {
  /** File, relative to the project root. */
  file: string;
  /** Its entries, by line. */
  entries: ResultEntry[];
}

/** Where a question is asked. */
export interface Place {
  /** The folder of the workspace, which holds the settings. */
  folder: WorkspaceFolder;
  /** The directory the command runs in: a repository, or else the folder. */
  cwd: string;
}

/** What the status bar item shows. */
export type StatusState =
  | { kind: 'current' | 'behind' | 'none'; answer: StatusAnswer }
  | { kind: 'failed'; failure: FailureKind; message: string; detail: FailureDetail };

/** How far the person is from being able to ask, for the welcome views. */
export type SetupState = 'missing' | 'outdated' | 'noRepository' | 'noGraph' | 'ready' | 'failed';

/** Which steps of the walkthrough the state shows as done. */
export interface DoneSteps {
  /** The command is installed and recent enough. */
  command: boolean;
  /** The open folder is a project. */
  repository: boolean;
  /** The project has a graph. */
  graph: boolean;
}

/** A button that runs a command. */
export interface Action {
  /** Text of the button. */
  label: string;
  /** Command it runs. */
  command: string;
}

/** What the extension gives to whoever activates it. */
export interface ExtensionApi {
  /** The last state of the status bar item. */
  status(): StatusState | undefined;
  /** The state the welcome views and the walkthrough follow. */
  setup(): SetupState;
  /** The files of the results view. */
  results(): readonly FileGroup[];
  /** The lines of the call chain view below a line, or the first one. */
  chain(node?: ChainNode): Promise<ChainNode[]>;
  /** What the webview of calls shows, when it is open. */
  map(): Page | undefined;
  /** What selecting a function of the webview does. */
  openMapNode(index: number): Promise<void>;
}
