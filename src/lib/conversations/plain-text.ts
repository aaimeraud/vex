// Plain text out of a Markdown message, for titles and previews.

/** True for a code fence marker line ("```rust", "~~~"). */
export function isFence(line: string): boolean {
  return /^\s*(```|~~~)/.test(line);
}

/** One line of Markdown as plain text, on one line. */
export function stripMarkdown(line: string): string {
  return (
    line
      .trim()
      // Block markers, possibly nested: "> - ", "## ", "1. ", "- [ ] ".
      .replace(/^(?:(?:>|#{1,6}|[-*+]|\d+[.)]|\[[ xX]\])\s+)+/, "")
      // Images and links keep their text.
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      // Emphasis, strikethrough and inline code markers.
      .replace(/[*~`]+/g, "")
      // Underscores only as emphasis, not inside words (read_to_string).
      .replace(/(^|[^\p{L}\p{N}])_+|_+(?=[^\p{L}\p{N}]|$)/gu, "$1")
      // Thematic breaks ("---", "***") leave only dashes.
      .replace(/^[-=\s]+$/, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** At most `max` characters, "…" included, cut at a word when possible. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const room = max - 1; // keep a place for "…"
  const lastSpace = text.lastIndexOf(" ", room);
  // Cut at a word boundary unless that would lose too much of the text.
  const cut = lastSpace > room * 0.6 ? lastSpace : room;
  return `${text.slice(0, cut).trimEnd()}…`;
}
