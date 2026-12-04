import { describe, expect, it } from "vitest";

import { TITLE_FALLBACK, titleFromMessage, validateTitle } from "./title";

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

describe("validateTitle", () => {
  it("keeps a title, trimmed", () => {
    expect(validateTitle("  Budget vélo  ")).toEqual({ ok: true, title: "Budget vélo" });
  });

  it("refuses an empty title", () => {
    expect(validateTitle("   ")).toMatchObject({ ok: false });
  });

  it("accepts 100 characters, refuses 101, counting emoji as one", () => {
    expect(validateTitle("é".repeat(100))).toMatchObject({ ok: true });
    expect(validateTitle("a".repeat(101))).toMatchObject({ ok: false });
    expect(validateTitle("🚲".repeat(100))).toMatchObject({ ok: true });
  });

  it("refuses the name of the empty screen, whatever its case", () => {
    expect(validateTitle("Nouvelle   CONVERSATION")).toMatchObject({ ok: false });
  });
});
