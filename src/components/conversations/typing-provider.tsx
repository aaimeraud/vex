"use client";

import { useParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  receiveTyping,
  typingSender,
  whoIsTyping,
  type TypingSignal,
  type TypingState,
} from "@/lib/realtime/typing";
import { UNKNOWN_PROFILE, type ParticipantProfile } from "@/lib/profile/profile";
import { typingChannels } from "@/lib/realtime/typing-channels";

// Realtime caps the channels of one connection (100 by default), the live
// changes channel included. The lists are newest first: older conversations
// show no signal in the list, but the open one always joins its channel.
const TYPING_CHANNELS_MAX = 50;

type TypingContextValue = {
  /** The profile of whoever types in the conversation, or null. */
  typer: (conversationId: string) => ParticipantProfile | null;
  send: (conversationId: string, typing: boolean) => void;
};

const TypingContext = createContext<TypingContextValue | null>(null);

/** Joins the typing channels of the listed conversations, for the whole view. */
export function TypingProvider({
  selfId,
  profiles,
  conversationIds,
  children,
}: {
  selfId: string;
  /** Names and photos by participant id: the signal shows both. */
  profiles: Readonly<Record<string, ParticipantProfile>>;
  /** Newest first, as the list shows them. */
  conversationIds: readonly string[];
  children: ReactNode;
}) {
  const [state, setState] = useState<TypingState>(new Map());
  // The time the state is read at: moved by signals and by the next expiry,
  // so the view re-renders when a signal runs out.
  const [now, setNow] = useState(0);
  const channels = useRef<ReturnType<typeof typingChannels> | null>(null);

  useEffect(() => {
    const opened = typingChannels((conversationId, signal) => {
      // Another tab of the same person: not someone else typing.
      if (signal.participantId === selfId) return;
      const at = Date.now();
      setState((current) => receiveTyping(current, conversationId, signal, at));
      setNow(at);
    });
    channels.current = opened;
    return () => {
      opened.close();
      channels.current = null;
    };
  }, [selfId]);

  // /c/[id] and /admin/c/[id]: the open conversation.
  const { id: openId } = useParams<{ id?: string }>();
  const joined = conversationIds.slice(0, TYPING_CHANNELS_MAX);
  if (openId !== undefined && !joined.includes(openId)) joined.push(openId);
  // A string: the effect reruns when the ids change, not on every render.
  const idsKey = joined.join(",");
  useEffect(() => {
    channels.current?.sync(idsKey === "" ? [] : idsKey.split(","));
    // selfId: the first effect replaced the channels, which start empty.
  }, [idsKey, selfId]);

  useEffect(() => {
    const nextExpiry = Math.min(
      ...[...state.values()].map((entry) => entry.until).filter((until) => until > now),
    );
    if (!Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(() => setNow(Date.now()), nextExpiry - now);
    return () => clearTimeout(timer);
  }, [state, now]);

  // Stable while the person is: the composer's throttle lives across renders.
  const send = useCallback(
    (conversationId: string, typing: boolean) => {
      const signal: TypingSignal = { participantId: selfId, typing };
      channels.current?.send(conversationId, signal);
    },
    [selfId],
  );

  const value = useMemo<TypingContextValue>(
    () => ({
      typer: (conversationId) => {
        const participantId = whoIsTyping(state, conversationId, now);
        return participantId === null ? null : (profiles[participantId] ?? UNKNOWN_PROFILE);
      },
      send,
    }),
    [state, now, profiles, send],
  );

  return <TypingContext value={value}>{children}</TypingContext>;
}

/** Who types in the conversation (a nameless profile if unknown), or null. */
export function useTyper(conversationId: string): ParticipantProfile | null {
  return useContext(TypingContext)?.typer(conversationId) ?? null;
}

/** Feeds the composer's draft to the typing signal of the conversation. */
export function useTypingDraft(conversationId: string): (draft: string) => void {
  const send = useContext(TypingContext)?.send;
  // One sender per conversation: it keeps the 2 s throttle between drafts.
  // Were React to drop this memo, a new sender only sends one signal early.
  const sender = useMemo(
    () => typingSender((typing) => send?.(conversationId, typing)),
    [send, conversationId],
  );
  // Leaving the conversation mid-draft: "stopped", not 5 s of a ghost.
  useEffect(() => () => sender(""), [sender]);
  return sender;
}
