// The title of a conversation, taken from its first message: the first line
// with text, Markdown removed, about 60 characters. Shared by the server
// (createConversation) and, later, the client.

export const TITLE_MAX_LENGTH = 60;
export const TITLE_FALLBACK = "Sans titre";

// The label of the empty screen: never stored as a title.
const SCREEN_LABEL = "nouvelle conversation";

export function titleFromMessage(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) continue; // code fence markers
    const text = stripMarkdown(line);
    if (text === "" || text.toLowerCase() === SCREEN_LABEL) continue;
    return truncate(text);
  }
  return TITLE_FALLBACK;
}

function stripMarkdown(line: string): string {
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

function truncate(text: string): string {
  if (text.length <= TITLE_MAX_LENGTH) return text;
  const room = TITLE_MAX_LENGTH - 1; // keep a place for "…"
  const lastSpace = text.lastIndexOf(" ", room);
  // Cut at a word boundary unless that would lose too much of the line.
  const cut = lastSpace > room * 0.6 ? lastSpace : room;
  return `${text.slice(0, cut).trimEnd()}…`;
}
