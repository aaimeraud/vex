// The typing signal: who is writing in a conversation, right now. It travels
// on the conversation's private Broadcast channel and is never stored.

/** The sender says "still typing" at most this often. */
export const TYPING_SEND_INTERVAL_MS = 2_000;

/**
 * Without news for this long, the receiver forgets the signal: covers a
 * closed tab or a lost "stopped", with room for a late "still typing".
 */
export const TYPING_TTL_MS = 5_000;

/** The private channel of a conversation (see the realtime.messages policies). */
export function typingTopic(conversationId: string) {
  return `typing:${conversationId}`;
}

export type TypingSignal = { participantId: string; typing: boolean };

/** The payload of a broadcast, if it is a typing signal. */
export function typingSignal(payload: unknown): TypingSignal | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("participantId" in payload) || !("typing" in payload)) return null;
  const { participantId, typing } = payload;
  if (typeof participantId !== "string" || typeof typing !== "boolean") return null;
  return { participantId, typing };
}

/**
 * Turns draft changes into signals: "typing" at most every 2 s while the
 * draft has text, "stopped" once when it empties (sent or erased).
 */
export function typingSender(send: (typing: boolean) => void, now: () => number = Date.now) {
  let lastSentAt: number | null = null;
  return (draft: string) => {
    if (draft.trim() === "") {
      if (lastSentAt !== null) send(false);
      lastSentAt = null;
      return;
    }
    if (lastSentAt === null || now() - lastSentAt >= TYPING_SEND_INTERVAL_MS) {
      send(true);
      lastSentAt = now();
    }
  };
}

/** Who types in which conversation, and until when. */
export type TypingState = ReadonlyMap<string, { participantId: string; until: number }>;

/** The state after a signal: a new map, the given one is left as is. */
export function receiveTyping(
  state: TypingState,
  conversationId: string,
  signal: TypingSignal,
  now: number,
): TypingState {
  const next = new Map(state);
  if (signal.typing) {
    next.set(conversationId, { participantId: signal.participantId, until: now + TYPING_TTL_MS });
  } else {
    next.delete(conversationId);
  }
  return next;
}

/** The participant typing in the conversation, or null. */
export function whoIsTyping(state: TypingState, conversationId: string, now: number) {
  const entry = state.get(conversationId);
  return entry !== undefined && now < entry.until ? entry.participantId : null;
}
