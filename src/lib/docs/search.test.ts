import { describe, expect, it } from "vitest";

import { headingsOf, search, slugify, type DocsIndex } from "./search";

describe("slugify", () => {
  it("makes a readable anchor without accents or punctuation", () => {
    expect(slugify("Encres des moments de la journée")).toBe("encres-des-moments-de-la-journee");
    expect(slugify("Lu, non lu et « Lu »")).toBe("lu-non-lu-et-lu");
    expect(slugify("  `cn()` et les tokens ")).toBe("cn-et-les-tokens");
  });
});

describe("headingsOf", () => {
  it("lists the level 2 and 3 headings, never the page title", () => {
    const mdx = ["# Titre", "", "## Couleurs", "texte", "### Le **verre**", "#### Trop profond"].join("\n");
    expect(headingsOf(mdx)).toEqual([
      { depth: 2, text: "Couleurs", id: "couleurs" },
      { depth: 3, text: "Le verre", id: "le-verre" },
    ]);
  });

  it("ignores lines that only look like headings inside code blocks", () => {
    const mdx = ["## Avant", "```bash", "## un commentaire shell", "```", "## Après"].join("\n");
    expect(headingsOf(mdx).map((h) => h.text)).toEqual(["Avant", "Après"]);
  });

  it("keeps the text of links and inline code", () => {
    expect(headingsOf("## La [doc](https://example.com) de `Dither`")[0]?.text).toBe("La doc de Dither");
  });
});

const INDEX: DocsIndex = [
  {
    slug: "design-system",
    title: "Design system",
    section: "Interface",
    headings: [
      { depth: 2, text: "Couleurs", id: "couleurs" },
      { depth: 2, text: "Bouquet tramé", id: "bouquet-trame" },
    ],
  },
  {
    slug: "temps-reel",
    title: "Temps réel",
    section: "Fonctionnalités",
    headings: [{ depth: 2, text: "Le design du canal", id: "le-design-du-canal" }],
  },
];

describe("search", () => {
  it("finds a page by its title, before the headings that match", () => {
    const results = search(INDEX, "design");
    expect(results[0]).toMatchObject({ href: "/docs/design-system", label: "Design system" });
    expect(results.map((r) => r.href)).toContain("/docs/temps-reel#le-design-du-canal");
  });

  it("finds a heading, without caring about accents or case", () => {
    expect(search(INDEX, "TRAME")).toEqual([
      { href: "/docs/design-system#bouquet-trame", label: "Bouquet tramé", context: "Design system" },
    ]);
    expect(search(INDEX, "temps reel")[0]?.href).toBe("/docs/temps-reel");
  });

  it("needs every word of the query", () => {
    expect(search(INDEX, "bouquet couleurs")).toEqual([]);
  });

  it("returns nothing for an empty query", () => {
    expect(search(INDEX, "   ")).toEqual([]);
  });
});
