import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/supabase/database.types";

import {
  createTestParticipant,
  deleteTestParticipant,
  type TestParticipant,
} from "../../../test/participants";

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

/** Collects what this client is told: message bodies, conversation titles, reads. */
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
});
