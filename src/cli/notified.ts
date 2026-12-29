const KEPT = 20;

/**
 * The commits already told about, once one more is added.
 *
 * @param told - Commits told about, oldest first.
 * @param head - A commit of `HEAD`.
 * @returns The new list, bounded, or `null` when the commit was already told about.
 */
export function remember(told: readonly string[], head: string): string[] | null {
  return told.includes(head) ? null : [...told, head].slice(-KEPT);
}
