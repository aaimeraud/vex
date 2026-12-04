import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { allPages } from "./navigation";
import { headingsOf, type DocsIndex } from "./search";

// Read when the docs are built (the pages are static): the index ships to the
// browser with the layout, and the search runs there.
export async function docsIndex(): Promise<DocsIndex> {
  return Promise.all(
    allPages().map(async (page) => {
      const mdx = await readFile(join(process.cwd(), "content/docs", `${page.slug}.mdx`), "utf8");
      return { slug: page.slug, title: page.title, section: page.section, headings: headingsOf(mdx) };
    }),
  );
}
