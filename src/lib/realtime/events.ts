import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

// The events the views react to, out of Realtime's raw payloads.

type Tables = Database["public"]["Tables"];
export type MessageRow = Tables["messages"]["Row"];
export type ConversationRow = Tables["conversations"]["Row"];

export type ChangeEvent =
  | { kind: "message"; change: "insert" | "update"; message: MessageRow }
  | { kind: "conversation"; change: "insert" | "update"; conversation: ConversationRow }
  // Deletes are not filtered by RLS: they only carry the id.
  | { kind: "conversation-deleted"; id: string };

export function messageEvent(
  payload: RealtimePostgresChangesPayload<MessageRow>,
): ChangeEvent | null {
  switch (payload.eventType) {
    case "INSERT":
      return { kind: "message", change: "insert", message: payload.new };
    case "UPDATE":
      return { kind: "message", change: "update", message: payload.new };
    case "DELETE":
      // Messages only go with their conversation, whose delete is enough.
      return null;
  }
}

export function conversationEvent(
  payload: RealtimePostgresChangesPayload<ConversationRow>,
): ChangeEvent | null {
  switch (payload.eventType) {
    case "INSERT":
      return { kind: "conversation", change: "insert", conversation: payload.new };
    case "UPDATE":
      return { kind: "conversation", change: "update", conversation: payload.new };
    case "DELETE":
      return payload.old.id === undefined
        ? null
        : { kind: "conversation-deleted", id: payload.old.id };
  }
}
