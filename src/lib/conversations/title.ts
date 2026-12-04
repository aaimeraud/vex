import { fr } from "@/lib/typography";

import { isFence, stripMarkdown, truncate } from "./plain-text";

// The title of a conversation, taken from its first message: the first line
// with text, Markdown removed, about 60 characters. Used by createConversation.

export const TITLE_MAX_LENGTH = 60;
export const TITLE_FALLBACK = "Sans titre";

// The label of the empty screen: never stored as a title.
const SCREEN_LABEL = "nouvelle conversation";

export function titleFromMessage(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    if (isFence(line)) continue;
    const text = stripMarkdown(line);
    if (text === "" || text.toLowerCase() === SCREEN_LABEL) continue;
    return truncate(text, TITLE_MAX_LENGTH);
  }
  return TITLE_FALLBACK;
}

// A title chosen by hand (renaming): same rules as the table's check
// constraints, checked first to answer in French.
export const RENAMED_TITLE_MAX_LENGTH = 100;

export type TitleValidation = { ok: true; title: string } | { ok: false; error: string };

export function validateTitle(input: string): TitleValidation {
  // Spaces around a title are never meant: stored trimmed.
  const title = input.trim();
  if (title === "") return { ok: false, error: fr("Le titre est vide.") };
  // PostgreSQL counts characters (code points), not UTF-16 units.
  if ([...title].length > RENAMED_TITLE_MAX_LENGTH) {
    return { ok: false, error: fr(`Le titre dépasse ${RENAMED_TITLE_MAX_LENGTH} caractères.`) };
  }
  if (title.replace(/\s+/g, " ").toLowerCase() === SCREEN_LABEL) {
    return { ok: false, error: fr("Choisis un titre qui parle de la conversation.") };
  }
  return { ok: true, title };
}
