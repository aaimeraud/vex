import { describe, expect, it } from "vitest";

import { fr } from "./typography";

const NBSP = " "; // espace insécable
const NNBSP = " "; // espace fine insécable

describe("fr", () => {
  it("turns straight apostrophes into curly ones", () => {
    expect(fr("L'erreur est humaine")).toBe("L’erreur est humaine");
  });

  it("puts a thin no-break space before ? ! and ;", () => {
    expect(fr("Bien dormi ?")).toBe(`Bien dormi${NNBSP}?`);
    expect(fr("Bien dormi?")).toBe(`Bien dormi${NNBSP}?`);
    expect(fr("Vite !")).toBe(`Vite${NNBSP}!`);
    expect(fr("un ; deux")).toBe(`un${NNBSP}; deux`);
  });

  it("puts a no-break space before a colon that follows a space", () => {
    expect(fr("Note : bientôt")).toBe(`Note${NBSP}: bientôt`);
  });

  it("leaves times and URLs alone", () => {
    expect(fr("À 14:32 sur https://vex.example")).toBe("À 14:32 sur https://vex.example");
    expect(fr("Va sur https://vex.example/?q=1!")).toBe(`Va sur https://vex.example/?q=1${NNBSP}!`);
  });

  it("leaves a sign inside a word alone", () => {
    expect(fr("a?b x!y")).toBe("a?b x!y");
  });

  it("turns straight double quotes into French quotes with no-break spaces", () => {
    expect(fr('Le bouton "Envoyer"')).toBe(`Le bouton «${NBSP}Envoyer${NBSP}»`);
  });

  it("is idempotent", () => {
    const once = fr('"Bien dormi ?" L\'heure : 8 h !');
    expect(fr(once)).toBe(once);
  });
});
