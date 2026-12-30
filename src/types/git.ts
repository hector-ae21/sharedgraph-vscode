/** The parts of the API of the built-in Git extension that are used. */
export interface GitExtension {
  getAPI(version: 1): GitApi;
}

/** The repositories the Git extension has open. */
export interface GitApi {
  readonly repositories: GitRepository[];
  onDidOpenRepository(listener: (repository: GitRepository) => void): { dispose(): void };
}

/** One repository and its changes. */
export interface GitRepository {
  readonly rootUri: { readonly fsPath: string };
  readonly state: {
    readonly HEAD: { readonly name?: string; readonly commit?: string } | undefined;
    onDidChange(listener: () => void): { dispose(): void };
  };
}
