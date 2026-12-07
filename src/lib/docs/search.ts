// The search of the docs site (/docs): an index of page titles and headings,
// built from the MDX files when the site is built, then searched in the
// browser. No service and no dependency: the docs are a few dozen pages.

export type Heading = { depth: 2 | 3; text: string; id: string };
export type DocsPage = { slug: string; title: string; section: string; headings: Heading[] };
export type DocsIndex = readonly DocsPage[];
export type SearchResult = {
  href: string;
  label: string;
  /** The page a heading belongs to; absent for a page itself. */
  context?: string;
};

const MAX_RESULTS = 8;

/** Lowercase, no accents: « Journée » and « journee » compare equal. */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** The anchor of a heading: « Encres de la journée » → encres-de-la-journee. */
export function slugify(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Inline Markdown of a heading, down to its words: links, code, emphasis.
function plainHeading(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]/g, "")
    .trim();
}

/** The level 2 and 3 headings of an MDX page, outside code blocks. */
export function headingsOf(mdx: string): Heading[] {
  const headings: Heading[] = [];
  let inFence = false;
  for (const line of mdx.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match === null) continue;
    const [, hashes = "", raw = ""] = match;
    const text = plainHeading(raw);
    headings.push({ depth: hashes.length === 2 ? 2 : 3, text, id: slugify(text) });
  }
  return headings;
}

/**
 * Pages whose title holds every word of the query, then headings that do.
 * Accents and case are ignored.
 */
export function search(index: DocsIndex, query: string): SearchResult[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const matches = (text: string) => {
    const haystack = normalize(text);
    return words.every((word) => haystack.includes(word));
  };

  const pages: SearchResult[] = [];
  const headings: SearchResult[] = [];
  for (const page of index) {
    const href = `/docs/${page.slug}`;
    if (matches(page.title)) pages.push({ href, label: page.title });
    for (const heading of page.headings) {
      if (matches(heading.text)) {
        headings.push({ href: `${href}#${heading.id}`, label: heading.text, context: page.title });
      }
    }
  }
  return [...pages, ...headings].slice(0, MAX_RESULTS);
}
