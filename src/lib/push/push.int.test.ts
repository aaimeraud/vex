import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createConversation,
  editMessage,
  markConversationRead,
  replyToConversation,
  sendMessage,
} from "@/lib/conversations/actions";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  type TestParticipant,
} from "../../../test/participants";

import type { PushTarget, SendOutcome } from "./adapter";
import { listPushDevices, removePushDevice, savePushDevice, sendTestPush } from "./actions";
import type { PushMessage } from "./payload";

// The fake adapter: records every push instead of sending it, and answers
// what the test asks for.
type Answer = (endpoint: string) => Promise<SendOutcome>;
const fake = vi.hoisted(() => {
  const sendsFine: Answer = () => Promise.resolve({ ok: true });
  const sent: { endpoint: string; payload: string }[] = [];
  return { sent, answer: sendsFine };
});
vi.mock("@/lib/push/web-push-adapter", () => ({
  sendWithWebPush: (target: PushTarget, payload: string) => {
    fake.sent.push({ endpoint: target.endpoint, payload });
    return fake.answer(target.endpoint);
  },
}));

const admin = createAdminClient();
let camille: TestParticipant;
let leo: TestParticipant;
// Endpoints unique to this run: other accounts' devices may exist locally.
const phone = `https://push.example/${randomUUID()}`;
const laptop = `https://push.example/${randomUUID()}`;

function device(endpoint: string, deviceName = "iPhone · Safari") {
  return { endpoint, p256dh: "BPk1-key", auth: "auth-secret", deviceName };
}

/** The pushes this test sent to Léo's devices. */
function pushesToLeo(): { endpoint: string; message: PushMessage }[] {
  return fake.sent
    .filter((push) => push.endpoint === phone || push.endpoint === laptop)
    // The payload is the module's own JSON.stringify of a PushMessage.
    .map((push) => ({ endpoint: push.endpoint, message: JSON.parse(push.payload) as PushMessage }));
}

async function leoEndpoints(): Promise<string[]> {
  const { data } = await admin.from("push_subscriptions").select("endpoint").eq("participant_id", leo.id);
  return (data ?? []).map((row) => row.endpoint).sort();
}

async function countToAnswer(): Promise<number> {
  const { data } = await admin.rpc("count_to_answer");
  return data ?? -1;
}

/** A conversation Camille opened, with the push of its first message forgotten. */
async function newConversation(body = "Bonjour"): Promise<string> {
  await signInAs(camille);
  const created = await createConversation(body);
  if (!created.ok) throw new Error(created.error);
  fake.sent = [];
  return created.id;
}

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
  leo = await createTestParticipant("responder", "Léo");
});

afterAll(async () => {
  await Promise.all([camille, leo].map(deleteTestParticipant));
});

beforeEach(() => {
  fake.sent = [];
  fake.answer = () => Promise.resolve({ ok: true });
});

describe("the responder's devices", () => {
  it("saves a device, once per endpoint", async () => {
    await signInAs(leo);

    expect(await savePushDevice(device(phone))).toEqual({ ok: true });
    expect(await savePushDevice(device(phone))).toEqual({ ok: true });
    expect(await savePushDevice(device(laptop, "Mac · Safari"))).toEqual({ ok: true });

    expect(await leoEndpoints()).toEqual([phone, laptop].sort());
  });

  it("refreshes last_seen_at when the app opens again", async () => {
    await signInAs(leo);
    await admin
      .from("push_subscriptions")
      .update({ last_seen_at: "2026-01-01T00:00:00Z" })
      .eq("endpoint", phone);

    await savePushDevice(device(phone));

    const { data } = await admin.from("push_subscriptions").select("last_seen_at").eq("endpoint", phone).single();
    expect(new Date(data?.last_seen_at ?? 0).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("lists them by name", async () => {
    await signInAs(leo);

    const result = await listPushDevices();

    expect(result.ok && result.devices.map((d) => d.deviceName).sort()).toEqual(["Mac · Safari", "iPhone · Safari"]);
  });

  it("refuses an endpoint that is not https", async () => {
    await signInAs(leo);

    expect((await savePushDevice(device("http://push.example/plain"))).ok).toBe(false);
  });

  it("refuses the user: only the responder receives notifications", async () => {
    await signInAs(camille);

    expect(await savePushDevice(device(`https://push.example/${randomUUID()}`))).toEqual({
      ok: false,
      error: "Tu ne peux pas faire cette action.",
    });
    expect(await listPushDevices()).toMatchObject({ ok: false });
  });

  it("refuses the user the test notification", async () => {
    await signInAs(camille);

    expect(await sendTestPush()).toEqual({ ok: false, error: "Tu ne peux pas faire cette action." });
    expect(pushesToLeo()).toEqual([]);
  });

  it("sends the test notification to every device, through the module", async () => {
    await signInAs(leo);

    expect(await sendTestPush()).toEqual({ ok: true, sent: 2 });

    const pushes = pushesToLeo();
    expect(pushes.map((p) => p.endpoint).sort()).toEqual([phone, laptop].sort());
    expect(pushes[0]?.message.notification).toMatchObject({ title: "Vex", navigate: "https://vex.test/admin" });
  });
});

describe("a message from the user", () => {
  it("notifies each of the responder's devices, with the preview and the badge", async () => {
    const id = await newConversation("Lire un fichier");
    await signInAs(camille);

    expect(await sendMessage(id, "Et en **Rust**, ça donne quoi ?")).toMatchObject({ ok: true });

    const pushes = pushesToLeo();
    expect(pushes).toHaveLength(2);
    expect(pushes[0]?.message).toEqual({
      web_push: 8030,
      notification: {
        title: "Lire un fichier",
        body: "Et en Rust, ça donne quoi ?",
        navigate: `https://vex.test/admin/c/${id}`,
        tag: id,
        lang: "fr",
        dir: "ltr",
        silent: false,
        app_badge: String(await countToAnswer()),
      },
    });
  });

  it("titles the first message of a conversation « Nouvelle conversation »", async () => {
    await signInAs(camille);

    const created = await createConversation("Une question sur les **traits**");

    expect(created.ok).toBe(true);
    const pushes = pushesToLeo();
    expect(pushes).toHaveLength(2);
    expect(pushes[0]?.message.notification).toMatchObject({
      title: "Nouvelle conversation",
      body: "Une question sur les traits",
    });
  });

  it("sends nothing for the responder's own reply", async () => {
    const id = await newConversation();
    await signInAs(leo);

    expect(await replyToConversation(id, "Bonjour Camille")).toMatchObject({ ok: true });

    expect(pushesToLeo()).toEqual([]);
  });

  it("sends nothing for an edit", async () => {
    const id = await newConversation();
    const { data } = await admin.from("messages").select("id").eq("conversation_id", id).single();
    await signInAs(camille);

    expect(await editMessage(data?.id ?? "", "Bonjour, finalement")).toEqual({ ok: true });

    expect(pushesToLeo()).toEqual([]);
  });

  it("sends nothing when the responder read the conversation less than a minute ago", async () => {
    const id = await newConversation();
    await signInAs(leo);
    await markConversationRead(id);
    await signInAs(camille);

    expect(await sendMessage(id, "Tu es là ?")).toMatchObject({ ok: true });

    expect(pushesToLeo()).toEqual([]);
  });

  it("removes a device the push service no longer knows (404 or 410)", async () => {
    const id = await newConversation();
    const stale = `https://push.example/${randomUUID()}`;
    await signInAs(leo);
    await savePushDevice(device(stale, "Vieil iPad · Safari"));
    fake.answer = (endpoint) =>
      Promise.resolve(endpoint === stale ? { ok: false, gone: true, reason: "status 410" } : { ok: true });
    await signInAs(camille);

    await sendMessage(id, "Encore une question");

    expect(fake.sent.map((push) => push.endpoint)).toContain(stale);
    expect(await leoEndpoints()).toEqual([phone, laptop].sort());
  });

  it("keeps a device after another failure", async () => {
    const id = await newConversation();
    fake.answer = () => Promise.resolve({ ok: false, gone: false, reason: "status 500" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await signInAs(camille);

    await sendMessage(id, "Encore une question");

    expect(await leoEndpoints()).toEqual([phone, laptop].sort());
    vi.mocked(console.error).mockRestore();
  });

  it("saves the message even when the adapter fails outright", async () => {
    const id = await newConversation();
    fake.answer = () => Promise.reject(new Error("push service down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await signInAs(camille);

    const result = await sendMessage(id, "Ce message doit arriver");

    expect(result).toMatchObject({ ok: true });
    const { data } = await admin.from("messages").select("body").eq("conversation_id", id);
    expect(data?.map((m) => m.body)).toContain("Ce message doit arriver");
    vi.mocked(console.error).mockRestore();
  });
});

describe("removing a device", () => {
  it("refuses the user, and leaves the device", async () => {
    await signInAs(leo);
    const listed = await listPushDevices();
    const phoneId = listed.ok ? listed.devices.find((d) => d.endpoint === phone)?.id : undefined;
    await signInAs(camille);

    expect((await removePushDevice(phoneId ?? "")).ok).toBe(false);

    expect(await leoEndpoints()).toContain(phone);
  });

  it("stops its notifications", async () => {
    await signInAs(leo);
    const listed = await listPushDevices();
    const laptopId = listed.ok ? listed.devices.find((d) => d.endpoint === laptop)?.id : undefined;

    expect(await removePushDevice(laptopId ?? "")).toEqual({ ok: true });

    expect(await leoEndpoints()).toEqual([phone]);
  });
});
