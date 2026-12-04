// A message that arrives is revealed word by word. Splitting keeps every
// space and line break, so the text reads exactly as written.

export type RevealSegment = {
  text: string;
  /** The word's position for the stagger, or null for the spaces. */
  word: number | null;
};

// Past this many words, the rest appear with the last one: a long message
// should not take seconds to finish appearing.
export const MAX_STAGGERED_WORDS = 120;

export function revealSegments(body: string): RevealSegment[] {
  let words = 0;
  return body
    .split(/(\s+)/)
    .filter((text) => text !== "")
    .map((text) => {
      if (/^\s+$/.test(text)) return { text, word: null };
      const word = Math.min(words, MAX_STAGGERED_WORDS);
      words += 1;
      return { text, word };
    });
}
