import { createClient } from "@/lib/supabase/client";

import {
  conversationEvent,
  messageEvent,
  readEvent,
  type ChangeEvent,
  type ConversationRow,
  type MessageRow,
  type ReadRow,
} from "./events";
import { keepSubscribed } from "./keep-subscribed";

// The only place that subscribes to Postgres Changes: messages,
// conversations and read rows (typing goes through typing-channels.ts). RLS decides which rows reach the participant. keepSubscribed() rejoins after a failure; a device back
// online or a tab back in the foreground wakes it, and `onResync` then asks
// the view to reload what may have been missed.

export type LiveChangesHandlers = {
  onEvent: (event: ChangeEvent) => void;
  onResync: () => void;
};

/** Subscribes to the changes the views show. Returns the unsubscribe. */
export function subscribeToChanges({ onEvent, onResync }: LiveChangesHandlers): () => void {
  const supabase = createClient();
  const emit = (event: ChangeEvent | null) => {
    if (event !== null) onEvent(event);
  };

  const subscription = keepSubscribed({
    onResync,
    async open(report) {
      // Without the session's token the channel joins as anonymous, and RLS
      // lets nothing through.
      await supabase.realtime.setAuth();
      const channel = supabase
        .channel(`changes:${crypto.randomUUID()}`)
        .on<MessageRow>(
          "postgres_changes",
          { event: "*", schema: "public", table: "messages" },
          (payload) => emit(messageEvent(payload)),
        )
        .on<ConversationRow>(
          "postgres_changes",
          { event: "*", schema: "public", table: "conversations" },
          (payload) => emit(conversationEvent(payload)),
        )
        .on<ReadRow>(
          "postgres_changes",
          { event: "*", schema: "public", table: "conversation_reads" },
          (payload) => emit(readEvent(payload)),
        )
        .subscribe((status) => report(status));
      return () => void supabase.removeChannel(channel);
    },
  });

  // A phone suspends the socket in the background.
  const wake = () => {
    if (document.visibilityState === "visible") subscription.wake();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);

  return () => {
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("online", wake);
    subscription.stop();
  };
}
