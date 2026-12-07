import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { requestOrigin } from "@/lib/request-origin";

import type { PushTarget } from "./adapter";
import { messageNotification, testNotification } from "./payload";
import { sendWithWebPush } from "./web-push-adapter";

// The notifications module. The only code that reads push_subscriptions for
// sending: with the service_role key, since the sender is the user and the
// devices are the responder's. Nothing here ever throws: a notification that
// fails is logged, and the message it announces is already saved.
// See content/docs/notifications.mdx.

// The responder who read the conversation less than a minute ago is reading
// it: the message reaches him live, a notification would only interrupt.
export const RECENT_READ_MS = 60_000;

/** Tells the responder's devices about a message the user just sent. */
export async function notifyNewMessage(messageId: string): Promise<void> {
  await notifySafely(() => notify(messageQuery().eq("id", messageId), false));
}

/** Tells the responder's devices about a conversation the user just opened. */
export async function notifyNewConversation(conversationId: string): Promise<void> {
  // Its only message is the first one.
  await notifySafely(() =>
    notify(messageQuery().eq("conversation_id", conversationId).order("created_at").limit(1), true),
  );
}

async function notifySafely(run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    console.error("notifying the responder failed", error);
  }
}

// The message with its conversation: the title, and the owner to tell the
// user's messages from the responder's.
function messageQuery() {
  return createAdminClient()
    .from("messages")
    .select("body, author_id, conversation_id, conversations!inner(title, owner_id)");
}

async function notify(query: ReturnType<typeof messageQuery>, newConversation: boolean): Promise<void> {
  const { data: message, error } = await query.maybeSingle();
  if (error !== null) throw new Error(`loading the message failed: ${error.message}`);
  // Only the user's messages notify: the owner is the user.
  if (message === null || message.author_id !== message.conversations.owner_id) return;

  const readSince = new Date(Date.now() - RECENT_READ_MS).toISOString();
  const [devices, readers, badge] = await Promise.all([
    allDevices(),
    createAdminClient()
      .from("conversation_reads")
      .select("participant_id")
      .eq("conversation_id", message.conversation_id)
      .gt("last_read_at", readSince),
    countToAnswer(),
  ]);
  if (readers.error !== null) throw new Error(`loading the reads failed: ${readers.error.message}`);
  const reading = new Set(readers.data.map((read) => read.participant_id));
  const targets = devices.filter((device) => !reading.has(device.participantId));
  if (targets.length === 0) return;

  const notification = messageNotification({
    origin: await requestOrigin(),
    conversationId: message.conversation_id,
    title: message.conversations.title,
    body: message.body,
    newConversation,
    badge,
  });
  await deliver(targets, JSON.stringify(notification));
}

/** The test notification, to every device of one participant. Returns how many received it. */
export async function sendTestNotification(participantId: string): Promise<number> {
  try {
    const [devices, badge] = await Promise.all([allDevices(), countToAnswer()]);
    const own = devices.filter((device) => device.participantId === participantId);
    if (own.length === 0) return 0;
    return await deliver(own, JSON.stringify(testNotification(await requestOrigin(), badge)));
  } catch (error) {
    console.error("sendTestNotification failed", error);
    return 0;
  }
}

type Device = PushTarget & { id: string; participantId: string };

async function allDevices(): Promise<Device[]> {
  const { data, error } = await createAdminClient()
    .from("push_subscriptions")
    .select("id, participant_id, endpoint, p256dh, auth");
  if (error !== null) throw new Error(`loading the devices failed: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    participantId: row.participant_id,
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth },
  }));
}

/** The conversations waiting for a reply: the icon's badge. */
async function countToAnswer(): Promise<number> {
  const { data, error } = await createAdminClient().rpc("count_to_answer");
  if (error !== null) throw new Error(`counting the conversations failed: ${error.message}`);
  return data;
}

/**
 * Sends to every device at once. A device the push service no longer knows
 * is removed; any other failure is only logged. Returns how many succeeded.
 */
async function deliver(devices: Device[], payload: string): Promise<number> {
  const outcomes = await Promise.all(
    devices.map((device) => sendWithWebPush({ endpoint: device.endpoint, keys: device.keys }, payload)),
  );
  const gone: string[] = [];
  outcomes.forEach((outcome, index) => {
    if (outcome.ok) return;
    const device = devices[index];
    if (device === undefined) return;
    if (outcome.gone) gone.push(device.id);
    else console.error("push failed", device.id, outcome.reason);
  });
  if (gone.length > 0) {
    const { error } = await createAdminClient().from("push_subscriptions").delete().in("id", gone);
    if (error !== null) console.error("removing expired devices failed", error.message);
  }
  return outcomes.filter((outcome) => outcome.ok).length;
}
