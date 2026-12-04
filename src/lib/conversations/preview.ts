import { isFence, stripMarkdown, truncate } from "./plain-text";

// The last message of a conversation, as one line of plain text: shown in
// the responder's list, and later in notifications.

export const PREVIEW_MAX_LENGTH = 120;

export function previewOf(body: string): string {
  const text = body
    .split(/\r?\n/)
    .filter((line) => !isFence(line))
    .map(stripMarkdown)
    .filter((line) => line !== "")
    .join(" ");
  return truncate(text, PREVIEW_MAX_LENGTH);
}
