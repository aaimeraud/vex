import { describe, expect, it } from "vitest";

import { MAX_STAGGERED_WORDS, revealSegments } from "./reveal";

describe("revealSegments", () => {
  it("numbers the words and keeps the spaces between them", () => {
    expect(revealSegments("Avec  std::fs.\nEssaie")).toEqual([
      { text: "Avec", word: 0 },
      { text: "  ", word: null },
      { text: "std::fs.", word: 1 },
      { text: "\n", word: null },
      { text: "Essaie", word: 2 },
    ]);
  });

  it("joins back into the message", () => {
    const body = " Bonjour,\n\n  voici la réponse. ";
    expect(revealSegments(body).map((s) => s.text).join("")).toBe(body);
  });

  it("stops staggering after the first words, so a long message does not crawl", () => {
    const segments = revealSegments("mot ".repeat(MAX_STAGGERED_WORDS + 50));
    const last = segments.filter((s) => s.word !== null).at(-1);
    expect(last?.word).toBe(MAX_STAGGERED_WORDS);
  });
});
