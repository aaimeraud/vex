import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  signOutOfJar,
  type TestParticipant,
} from "../../../test/participants";

import { createConversation, sendMessage } from "./actions";

const admin = createAdminClient();
let camille: TestParticipant;
let sacha: TestParticipant;
let leo: TestParticipant;

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
  sacha = await createTestParticipant("user", "Sacha");
  leo = await createTestParticipant("responder", "Léo");
});

afterAll(async () => {
  // Their conversations and messages go with them (on delete cascade).
  await Promise.all([camille, sacha, leo].map(deleteTestParticipant));
});

async function conversationOf(id: string) {
  const { data } = await admin
    .from("conversations")
    .select("owner_id, title, messages(body, author_id)")
    .eq("id", id)
    .single();
  return data;
}

async function conversationCount(ownerId: string) {
  const { count } = await admin
    .from("conversations")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId);
  return count;
}

describe("createConversation", () => {
  it("creates the conversation with its first message and a title from it", async () => {
    await signInAs(camille);

    const result = await createConversation("## Lire un **fichier**\nEn Rust, si possible.");

    expect(result).toEqual({ ok: true, id: expect.any(String) });
    expect(result.ok && (await conversationOf(result.id))).toEqual({
      owner_id: camille.id,
      title: "Lire un fichier",
      messages: [{ body: "## Lire un **fichier**\nEn Rust, si possible.", author_id: camille.id }],
    });
  });

  it("refuses an empty message in French and creates nothing", async () => {
    await signInAs(sacha);

    expect(await createConversation("   ")).toEqual({
      ok: false,
      error: "Ton message est vide.",
    });
    expect(await conversationCount(sacha.id)).toBe(0);
  });

  it("refuses a message over 10 000 characters", async () => {
    await signInAs(sacha);

    const result = await createConversation("a".repeat(10_001));

    expect(result.ok).toBe(false);
    expect(await conversationCount(sacha.id)).toBe(0);
  });

  it("refuses the responder: only the user opens conversations", async () => {
    await signInAs(leo);

    expect(await createConversation("Bonjour")).toEqual({
      ok: false,
      error: "Tu ne peux pas faire cette action.",
    });
  });

  it("asks to sign in again without a session", async () => {
    signOutOfJar();

    expect(await createConversation("Bonjour")).toEqual({
      ok: false,
      error: "Ta session a expiré. Reconnecte-toi.",
    });
  });
});

describe("sendMessage", () => {
  let conversationId: string;

  beforeAll(async () => {
    await signInAs(camille);
    const result = await createConversation("Première question");
    if (!result.ok) throw new Error(result.error);
    conversationId = result.id;
  });

  it("adds the user's message to her conversation", async () => {
    await signInAs(camille);

    const result = await sendMessage(conversationId, "Et une deuxième");

    expect(result).toEqual({ ok: true, id: expect.any(String) });
    const conversation = await conversationOf(conversationId);
    expect(conversation?.messages).toContainEqual({ body: "Et une deuxième", author_id: camille.id });
  });

  it("lets the responder reply", async () => {
    await signInAs(leo);

    expect(await sendMessage(conversationId, "Voici la réponse")).toMatchObject({ ok: true });
  });

  it("hides the conversation from another account", async () => {
    await signInAs(sacha);

    expect(await sendMessage(conversationId, "Intrusion")).toEqual({
      ok: false,
      error: "Cette conversation n’existe pas.",
    });
  });

  it("refuses an identifier that is not a conversation id", async () => {
    await signInAs(camille);

    expect(await sendMessage("pas-un-uuid", "Bonjour")).toEqual({
      ok: false,
      error: "Cette conversation n’existe pas.",
    });
  });

  it("refuses an empty message", async () => {
    await signInAs(camille);

    expect(await sendMessage(conversationId, "\n")).toEqual({
      ok: false,
      error: "Ton message est vide.",
    });
  });
});
