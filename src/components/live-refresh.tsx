"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { subscribeToChanges } from "@/lib/realtime/live-changes";

// Events that arrive together cause one reload.
const COALESCE_MS = 150;

/**
 * Keeps the server-rendered list and thread live: any change the participant
 * may see, or a resync after a disconnection, reloads them. The server stays
 * the single source of truth, under RLS.
 */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (pending !== null) return;
      pending = setTimeout(() => {
        pending = null;
        router.refresh();
      }, COALESCE_MS);
    };
    const unsubscribe = subscribeToChanges({ onEvent: refresh, onResync: refresh });
    return () => {
      if (pending !== null) clearTimeout(pending);
      unsubscribe();
    };
  }, [router]);

  return null;
}
