import type { RealtimeChannel } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";

import { typingSignal, typingTopic, type TypingSignal } from "./typing";

const TYPING_EVENT = "typing";

// The browser client is a single instance, and it hands back a channel still
// leaving under the same topic: a join waits until the topic is free. Shared
// by every instance, so a remounted provider waits too.
const leaving = new Map<string, Promise<void>>();

/**
 * The private typing channels of a set of conversations. sync() follows the
 * list as it changes: it joins the new ones and leaves the ones gone, so a
 * channel is never joined twice.
 */
export function typingChannels(onSignal: (conversationId: string, signal: TypingSignal) => void) {
  const supabase = createClient();
  const channels = new Map<string, RealtimeChannel>();
  let wanted = new Set<string>();
  let closed = false;
  // Private channels check the session's token: without it the join is
  // anonymous and refused (see live-changes.ts).
  const authorized = supabase.realtime.setAuth().then(
    () => true,
    (error: unknown) => {
      console.error("typing channels: setting the token failed", error);
      return false;
    },
  );

  function join(conversationId: string) {
    const channel = supabase
      .channel(typingTopic(conversationId), { config: { private: true } })
      .on("broadcast", { event: TYPING_EVENT }, ({ payload }) => {
        const signal = typingSignal(payload);
        if (signal !== null) onSignal(conversationId, signal);
      })
      // supabase-js rejoins on its own after a drop: a missed signal expires
      // anyway, so nothing more to catch up.
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR") {
          console.error("typing channel failed", conversationId, error?.message);
        }
      });
    channels.set(conversationId, channel);
  }

  function leave(conversationId: string) {
    const channel = channels.get(conversationId);
    if (channel === undefined) return;
    channels.delete(conversationId);
    const topic = typingTopic(conversationId);
    const left = supabase.removeChannel(channel).then(
      (result) => {
        if (result !== "ok") console.error("leaving a typing channel failed", conversationId, result);
      },
      (error: unknown) => console.error("leaving a typing channel failed", conversationId, error),
    );
    leaving.set(topic, left);
    void left.finally(() => {
      if (leaving.get(topic) === left) leaving.delete(topic);
    });
  }

  async function apply() {
    if (!(await authorized) || closed) return;
    for (const id of channels.keys()) if (!wanted.has(id)) leave(id);
    for (const id of wanted) {
      if (channels.has(id)) continue;
      await leaving.get(typingTopic(id));
      // The list or the provider may have changed while waiting.
      if (closed || !wanted.has(id) || channels.has(id)) continue;
      join(id);
    }
  }

  return {
    sync(conversationIds: readonly string[]) {
      wanted = new Set(conversationIds);
      apply().catch((error: unknown) => console.error("joining typing channels failed", error));
    },
    send(conversationId: string, signal: TypingSignal) {
      const channel = channels.get(conversationId);
      // Not joined (yet): this signal is lost, the next one leaves within 2 s
      // and the receiver's expiry covers the gap.
      if (channel === undefined) return;
      channel.send({ type: "broadcast", event: TYPING_EVENT, payload: signal }).then(
        (result) => {
          if (result !== "ok") console.error("typing signal not sent", result);
        },
        (error: unknown) => console.error("typing signal not sent", error),
      );
    },
    close() {
      closed = true;
      for (const id of [...channels.keys()]) leave(id);
    },
  };
}
