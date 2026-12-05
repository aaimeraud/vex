import "server-only";

import { sendNotification, WebPushError } from "web-push";

import type { PushAdapter } from "./adapter";

// The real adapter: web-push encrypts the payload for the device and signs
// the request with the VAPID keys (Node.js runtime only). The private key
// never leaves the server.

// A message waits a day at most on the push service for an offline device.
const TIME_TO_LIVE_SECONDS = 24 * 60 * 60;
// Sending happens inside the message's Server Action: a slow push service
// must not hold it for long.
const SOCKET_TIMEOUT_MS = 5_000;
// The push service answers 404 or 410 for a subscription that no longer exists.
const GONE_STATUSES = new Set([404, 410]);

export const sendWithWebPush: PushAdapter = async (target, payload) => {
  try {
    await sendNotification(target, payload, {
      vapidDetails: vapidDetails(),
      TTL: TIME_TO_LIVE_SECONDS,
      urgency: "high",
      timeout: SOCKET_TIMEOUT_MS,
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof WebPushError) {
      return { ok: false, gone: GONE_STATUSES.has(error.statusCode), reason: `status ${error.statusCode}` };
    }
    return { ok: false, gone: false, reason: error instanceof Error ? error.message : "unknown error" };
  }
};

function vapidDetails() {
  return {
    // A real `mailto:` or `https:` address: push services may contact it.
    subject: required("VAPID_SUBJECT", process.env.VAPID_SUBJECT),
    publicKey: required("NEXT_PUBLIC_VAPID_PUBLIC_KEY", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
    privateKey: required("VAPID_PRIVATE_KEY", process.env.VAPID_PRIVATE_KEY),
  };
}

function required(name: string, value: string | undefined): string {
  if (value === undefined || value === "") {
    throw new Error(`Missing environment variable ${name}. See .env.example.`);
  }
  return value;
}
