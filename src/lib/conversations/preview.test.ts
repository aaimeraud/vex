import { describe, expect, it } from "vitest";

import { PREVIEW_MAX_LENGTH, previewOf } from "./preview";

describe("previewOf", () => {
  it("keeps a short message as written", () => {
    expect(previewOf("Avec std::fs.")).toBe("Avec std::fs.");
  });

  it("puts every line on one line", () => {
    expect(previewOf("Bonjour Camille,\n\nVoici la réponse.")).toBe(
      "Bonjour Camille, Voici la réponse.",
    );
  });

  it("removes the Markdown", () => {
    expect(previewOf("## Étapes\n- lire le **fichier**\n- voir [la doc](https://doc.rust-lang.org)")).toBe(
      "Étapes lire le fichier voir la doc",
    );
  });

  it("drops code fence markers but keeps the code", () => {
    expect(previewOf("Essaie :\n```rust\nlet x = 1;\n```")).toBe("Essaie : let x = 1;");
  });

  it("cuts a long message at a word, with an ellipsis", () => {
    const preview = previewOf("mot ".repeat(60));
    expect(preview.length).toBeLessThanOrEqual(PREVIEW_MAX_LENGTH);
    expect(preview.endsWith("mot…")).toBe(true);
  });

  it("returns an empty preview for a message without text", () => {
    expect(previewOf("```\n```")).toBe("");
  });
});
