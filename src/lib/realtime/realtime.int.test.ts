import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/supabase/database.types";

import {
  createTestParticipant,
  deleteTestParticipant,
  type TestParticipant,
} from "../../../test/participants";

import { typingTopic } from "./typing";

// Postgres Changes as the browsers receive them: each participant listens
// with their own session, and RLS decides which rows reach them.

let camille: TestParticipant;
let sacha: TestParticipant;
let leo: TestParticipant;
const clients: SupabaseClient<Database>[] = [];

async function signedInClient(participant: TestParticipant) {
  const client = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false } },
  );
  const { error } = await client.auth.signInWithPassword({
    email: participant.email,
    password: participant.password,
  });
  if (error !== null) throw new Error(`Test sign-in failed: ${error.code ?? error.message}`);
  // Like live-changes.ts: without the session's token, the channel joins as
  // anonymous and RLS lets nothing through.
  await client.realtime.setAuth();
  clients.push(client);
  return client;
}

/** Collects what this client is told: message bodies, edits, conversation titles, reads. */
async function listen(client: SupabaseClient<Database>) {
  const received: string[] = [];
  await new Promise<void>((resolve, reject) => {
    client
      .channel(`test-${crypto.randomUUID()}`)
      .on<Database["public"]["Tables"]["messages"]["Row"]>(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => received.push(payload.new.body),
      )
      .on<Database["public"]["Tables"]["messages"]["Row"]>(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        (payload) => received.push(`edit ${payload.new.body}`),
      )
      .on<Database["public"]["Tables"]["conversations"]["Row"]>(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversations" },
        (payload) => received.push(payload.new.title),
      )
      .on<Database["public"]["Tables"]["conversation_reads"]["Row"]>(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversation_reads" },
        (payload) => received.push(`read ${payload.new.conversation_id}`),
      )
      .subscribe((status, error) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(error ?? new Error(status));
      });
  });
  return received;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 2_000));

/** Joins a conversation's private typing channel; says whether Realtime let it in. */
function joinTyping(client: SupabaseClient<Database>, conversationId: string) {
  const received: unknown[] = [];
  const channel = client
    .channel(typingTopic(conversationId), { config: { private: true } })
    .on("broadcast", { event: "typing" }, ({ payload }) => received.push(payload));
  const joined = new Promise<boolean>((resolve) => {
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") resolve(true);
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") resolve(false);
    });
  });
  return { channel, received, joined };
}

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
  sacha = await createTestParticipant("user", "Sacha");
  leo = await createTestParticipant("responder", "Léo");
});

afterAll(async () => {
  await Promise.all(clients.map((client) => client.removeAllChannels()));
  await Promise.all([camille, sacha, leo].map(deleteTestParticipant));
});

describe("Realtime Postgres Changes", () => {
  it("sends a new conversation and its message to its participants only", async () => {
    const asCamille = await signedInClient(camille);
    const [toCamille, toLeo, toSacha] = await Promise.all([
      listen(asCamille),
      signedInClient(leo).then(listen),
      signedInClient(sacha).then(listen),
    ]);

    const title = `Temps réel ${crypto.randomUUID()}`;
    const body = `Bonjour ${crypto.randomUUID()}`;
    const { error } = await asCamille.rpc("create_conversation", { title, body });
    expect(error).toBeNull();
    await settle();

    expect(toCamille).toEqual(expect.arrayContaining([title, body]));
    expect(toLeo).toEqual(expect.arrayContaining([title, body]));
    expect(toSacha).not.toContain(title);
    expect(toSacha).not.toContain(body);
  });

  it("sends an edit to the conversation's participants only", async () => {
    const asCamille = await signedInClient(camille);
    const created = await asCamille.rpc("create_conversation", {
      title: `Modification ${crypto.randomUUID()}`,
      body: "Quel budget ?",
    });
    expect(created.error).toBeNull();
    const [toLeo, toSacha] = await Promise.all([
      signedInClient(leo).then(listen),
      signedInClient(sacha).then(listen),
    ]);

    const edited = `Quel budget pour un vélo ? ${crypto.randomUUID()}`;
    const { error } = await asCamille
      .from("messages")
      .update({ body: edited })
      .eq("conversation_id", created.data ?? "");
    expect(error).toBeNull();
    await settle();

    expect(toLeo).toContain(`edit ${edited}`);
    expect(toSacha).not.toContain(`edit ${edited}`);
  });

  it("sends a read to the conversation's participants only", async () => {
    const asCamille = await signedInClient(camille);
    const asLeo = await signedInClient(leo);
    const created = await asCamille.rpc("create_conversation", {
      title: `Lecture ${crypto.randomUUID()}`,
      body: "Tu as vu ?",
    });
    expect(created.error).toBeNull();
    const [toCamille, toSacha] = await Promise.all([
      listen(asCamille),
      signedInClient(sacha).then(listen),
    ]);

    const { error } = await asLeo.rpc("mark_conversation_read", { conversation_id: created.data ?? "" });
    expect(error).toBeNull();
    await settle();

    expect(toCamille).toContain(`read ${created.data}`);
    expect(toSacha).not.toContain(`read ${created.data}`);
  });

  it("lets only the participants join a typing channel, and carries the signal", async () => {
    const asCamille = await signedInClient(camille);
    const created = await asCamille.rpc("create_conversation", {
      title: `Frappe ${crypto.randomUUID()}`,
      body: "Une question",
    });
    expect(created.error).toBeNull();
    const conversationId = created.data ?? "";

    const fromCamille = joinTyping(asCamille, conversationId);
    const toLeo = joinTyping(await signedInClient(leo), conversationId);
    const toSacha = joinTyping(await signedInClient(sacha), conversationId);
    expect(await fromCamille.joined).toBe(true);
    expect(await toLeo.joined).toBe(true);
    expect(await toSacha.joined).toBe(false);

    const signal = { participantId: camille.id, typing: true };
    const sent = await fromCamille.channel.send({ type: "broadcast", event: "typing", payload: signal });
    expect(sent).toBe("ok");
    await settle();

    expect(toLeo.received).toEqual([signal]);
    expect(toSacha.received).toEqual([]);
  });

  it("refuses a typing channel to a visitor without a session", async () => {
    const anonymous = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false } },
    );
    clients.push(anonymous);
    const asCamille = await signedInClient(camille);
    const created = await asCamille.rpc("create_conversation", {
      title: `Anonyme ${crypto.randomUUID()}`,
      body: "Une question",
    });
    expect(created.error).toBeNull();

    expect(await joinTyping(anonymous, created.data ?? "").joined).toBe(false);
  });
});
