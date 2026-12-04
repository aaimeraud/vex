import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { allPages, DOCS_NAV, neighbours, type NavSection } from "./navigation";
import { headingsOf } from "./search";

const NAV: NavSection[] = [
  { title: "A", pages: [{ slug: "un", title: "Un" }, { slug: "deux", title: "Deux" }] },
  { title: "B", pages: [{ slug: "trois", title: "Trois" }] },
];

describe("neighbours", () => {
  it("links across sections, in reading order", () => {
    expect(neighbours("deux", NAV)).toEqual({
      previous: { slug: "un", title: "Un" },
      next: { slug: "trois", title: "Trois" },
    });
  });

  it("has no previous page at the start and no next page at the end", () => {
    expect(neighbours("un", NAV).previous).toBeNull();
    expect(neighbours("trois", NAV).next).toBeNull();
  });

  it("knows nothing of an unknown page", () => {
    expect(neighbours("absente", NAV)).toEqual({ previous: null, next: null });
  });
});

describe("DOCS_NAV", () => {
  it("points only to MDX files that exist, each once", () => {
    const slugs = allPages().map((page) => page.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(existsSync(join(process.cwd(), "content/docs", `${slug}.mdx`)), slug).toBe(true);
    }
  });

  it("has sections with at least one page", () => {
    for (const section of DOCS_NAV) expect(section.pages.length).toBeGreaterThan(0);
  });
});

describe("content/docs", () => {
  const dir = join(process.cwd(), "content/docs");
  const files = readdirSync(dir).filter((file) => file.endsWith(".mdx"));

  it("lists every MDX file in the navigation, so no page is unreachable", () => {
    const slugs = new Set(allPages().map((page) => page.slug));
    for (const file of files) expect(slugs.has(file.replace(/\.mdx$/, "")), file).toBe(true);
  });

  it("gives each page the same title in its metadata and in the navigation", () => {
    for (const page of allPages()) {
      const mdx = readFileSync(join(dir, `${page.slug}.mdx`), "utf8");
      expect(/title:\s*"([^"]*)"/.exec(mdx)?.[1], page.slug).toBe(page.title);
    }
  });

  it("gives every heading of a page its own, non-empty anchor", () => {
    for (const file of files) {
      const ids = headingsOf(readFileSync(join(dir, file), "utf8")).map((heading) => heading.id);
      expect(ids.every((id) => id !== ""), file).toBe(true);
      expect(new Set(ids).size, file).toBe(ids.length);
    }
  });
});
