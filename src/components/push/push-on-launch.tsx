"use client";

import { useEffect } from "react";

import { savePushDevice } from "@/lib/push/actions";
import { currentPushSupport, currentSubscription, deviceOf, setBadge } from "@/lib/push/browser";

/**
 * At each opening of the admin view: sends this device's subscription again
 * (the browser may have renewed its keys; the server moves last_seen_at),
 * and sets the icon's badge to the conversations to answer. Renders nothing.
 */
export function PushOnLaunch({ toAnswer }: { toAnswer: number }) {
  useEffect(() => {
    // Never asks for anything: only an existing, allowed subscription.
    if (currentPushSupport() !== "ready" || Notification.permission !== "granted") return;
    currentSubscription()
      .then((subscription) => {
        const device = subscription === null ? null : deviceOf(subscription);
        return device === null ? null : savePushDevice(device);
      })
      .then((saved) => {
        if (saved !== null && !saved.ok) console.error("refreshing the push device failed", saved.error);
      })
      .catch((error: unknown) => console.error("refreshing the push device failed", error));
  }, []);

  // Again whenever the inbox changes (LiveRefresh reloads the layout).
  useEffect(() => {
    setBadge(toAnswer);
  }, [toAnswer]);

  return null;
}
