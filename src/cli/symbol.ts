const MAX_NAME = 200;
const UNREADABLE = /[\s\p{C}]/u;

/**
 * Whether a word of the editor can be asked about.
 *
 * @param word - The text under the cursor.
 * @returns `false` when it is empty, very long or holds spaces or control characters.
 */
export function isSymbol(word: string): boolean {
  return word.length > 0 && word.length <= MAX_NAME && !UNREADABLE.test(word);
}
