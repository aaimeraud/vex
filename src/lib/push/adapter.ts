// The narrow door between the notifications module and the push services.
// In production, web-push-adapter.ts goes through the network; in the tests,
// a fake records what would have been sent.

export type PushTarget = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type SendOutcome =
  | { ok: true }
  /** `gone`: the push service no longer knows this device (404 or 410). */
  | { ok: false; gone: boolean; reason: string };

/** Sends one encrypted payload to one device. Never throws. */
export type PushAdapter = (target: PushTarget, payload: string) => Promise<SendOutcome>;
