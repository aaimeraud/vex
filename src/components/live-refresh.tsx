"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import type { ChangeEvent } from "@/lib/realtime/events";
import { subscribeToChanges } from "@/lib/realtime/live-changes";

// Events that arrive together cause one reload.
const COALESCE_MS = 150;

/**
 * Keeps the server-rendered list and thread live: any change the participant
 * may see, or a resync after a disconnection, reloads them. The server stays
 * the single source of truth, under RLS.
 */
export function LiveRefresh({ home }: { home: string }) {
  const router = useRouter();
  // The conversation on screen, read inside the subscription without
  // resubscribing at each navigation.
  const { id } = useParams<{ id?: string }>();
  const openId = useRef(id);
  useEffect(() => {
    openId.current = id;
  }, [id]);

  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (pending !== null) return;
      pending = setTimeout(() => {
        pending = null;
        router.refresh();
      }, COALESCE_MS);
    };
    const onEvent = (event: ChangeEvent) => {
      // The other participant deleted the conversation on screen: its page
      // is gone, so back to the list rather than a "not found".
      if (event.kind === "conversation-deleted" && event.id === openId.current) {
        router.replace(home);
      }
      refresh();
    };
    const unsubscribe = subscribeToChanges({ onEvent, onResync: refresh });
    return () => {
      if (pending !== null) clearTimeout(pending);
      unsubscribe();
    };
  }, [router, home]);

  return null;
}
