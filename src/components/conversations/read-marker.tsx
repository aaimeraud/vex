"use client";

import { useEffect } from "react";

import { markConversationRead } from "@/lib/conversations/actions";

// While the conversation stays visible, the read time follows: the
// responder's notification will wait 60 s and skip a conversation read in
// the meantime, so this stays well under it.
const READ_REFRESH_MS = 30_000;

function mark(conversationId: string) {
  if (document.visibilityState !== "visible") return;
  markConversationRead(conversationId).then(
    (result) => {
      if (!result.ok) console.error("marking as read failed", result.error);
    },
    // The server unreachable: the next tick or message tries again.
    (error: unknown) => console.error("marking as read failed", error),
  );
}

/** Records the reads of the open conversation. Renders nothing. */
export function ReadMarker({
  conversationId,
  latestMessageId,
}: {
  conversationId: string;
  /** A new message on screen is read at once, not at the next refresh. */
  latestMessageId: string | null;
}) {
  useEffect(() => {
    const markThis = () => mark(conversationId);
    const timer = setInterval(markThis, READ_REFRESH_MS);
    document.addEventListener("visibilitychange", markThis);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", markThis);
    };
  }, [conversationId]);

  // Runs on mount too: opening the conversation reads it.
  useEffect(() => {
    mark(conversationId);
  }, [conversationId, latestMessageId]);

  return null;
}
