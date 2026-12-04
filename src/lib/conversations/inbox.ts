// Whose turn it is in a conversation. Computed from the last message, never
// stored, so it can never disagree with the messages.

export type Turn = "to-answer" | "answered";

export type InboxConversation = {
  id: string;
  ownerId: string;
  lastMessageAuthorId: string | null;
};

/**
 * Whether an author is the responder: anyone but the owner (a conversation
 * has one user and one responder). A deleted author (null) is nobody.
 */
export function isResponder(authorId: string | null, ownerId: string): boolean {
  return authorId !== null && authorId !== ownerId;
}

/** To answer when the owner wrote the last message, answered otherwise. */
export function turnOf(conversation: InboxConversation): Turn {
  return conversation.lastMessageAuthorId === conversation.ownerId ? "to-answer" : "answered";
}

/** The responder's two sections, each in the order of the given list. */
export function inboxSections<T extends InboxConversation>(
  conversations: readonly T[],
): { toAnswer: T[]; answered: T[] } {
  return {
    toAnswer: conversations.filter((c) => turnOf(c) === "to-answer"),
    answered: conversations.filter((c) => turnOf(c) === "answered"),
  };
}
