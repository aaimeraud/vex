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
