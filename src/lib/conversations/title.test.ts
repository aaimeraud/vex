import { describe, expect, it } from "vitest";

import { TITLE_FALLBACK, titleFromMessage } from "./title";

describe("titleFromMessage", () => {
  it("takes the first line of the message", () => {
    expect(titleFromMessage("Comment lire un fichier ?\nEn Rust, si possible.")).toBe(
      "Comment lire un fichier ?",
    );
  });

  it("skips leading blank lines", () => {
    expect(titleFromMessage("\n\n  Bonjour\n")).toBe("Bonjour");
  });

  it("removes Markdown: headings, emphasis, code and links", () => {
    expect(titleFromMessage("## Lire un **fichier** en `Rust`")).toBe("Lire un fichier en Rust");
    expect(titleFromMessage("Voir [la doc](https://doc.rust-lang.org) d'abord")).toBe(
      "Voir la doc d'abord",
    );
    expect(titleFromMessage("> - Une _citation_ en liste")).toBe("Une citation en liste");
    expect(titleFromMessage("1. Première étape")).toBe("Première étape");
  });

  it("keeps underscores inside words", () => {
    expect(titleFromMessage("Que fait read_to_string ?")).toBe("Que fait read_to_string ?");
  });

  it("uses the first line of code when the message starts with a code block", () => {
    expect(titleFromMessage("```rust\nfn main() {}\n```")).toBe("fn main() {}");
  });

  it("cuts a long line at a word boundary, around 60 characters, with an ellipsis", () => {
    const title = titleFromMessage(
      "Pourquoi mon programme plante quand je lis un fichier vide avec la bibliothèque standard",
    );
    expect(title).toBe("Pourquoi mon programme plante quand je lis un fichier vide…");
    expect(title.length).toBeLessThanOrEqual(60);
  });

  it("cuts a long word hard when there is no space to cut at", () => {
    const title = titleFromMessage("a".repeat(80));
    expect(title).toBe(`${"a".repeat(59)}…`);
  });

  it("never stores the screen label « Nouvelle conversation »", () => {
    expect(titleFromMessage("Nouvelle conversation\nJe voudrais un conseil")).toBe(
      "Je voudrais un conseil",
    );
    expect(titleFromMessage("nouvelle conversation")).toBe(TITLE_FALLBACK);
  });

  it("falls back when no line has text left", () => {
    expect(titleFromMessage("***\n---")).toBe(TITLE_FALLBACK);
  });
});
