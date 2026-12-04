import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  signOutOfJar,
  type TestParticipant,
} from "../../../test/participants";

import {
  archiveConversation,
  createConversation,
  deleteConversation,
  editMessage,
  hideConversation,
  markConversationRead,
  messageVersions,
  renameConversation,
  replyToConversation,
  sendMessage,
  showConversation,
  unarchiveConversation,
} from "./actions";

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

  it("refuses the responder: he replies with replyToConversation", async () => {
    await signInAs(leo);

    expect(await sendMessage(conversationId, "Voici la réponse")).toEqual({
      ok: false,
      error: "Tu ne peux pas faire cette action.",
    });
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

describe("replyToConversation", () => {
  let conversationId: string;

  beforeAll(async () => {
    await signInAs(camille);
    const result = await createConversation("Comment lire un fichier ?");
    if (!result.ok) throw new Error(result.error);
    conversationId = result.id;
  });

  async function lastAuthorOf(id: string) {
    const { data } = await admin
      .from("conversations")
      .select("last_message_author_id")
      .eq("id", id)
      .single();
    return data?.last_message_author_id;
  }

  it("adds the responder's reply, which answers the conversation", async () => {
    await signInAs(leo);

    const result = await replyToConversation(conversationId, "Avec std::fs.");

    expect(result).toEqual({ ok: true, id: expect.any(String) });
    const conversation = await conversationOf(conversationId);
    expect(conversation?.messages).toContainEqual({ body: "Avec std::fs.", author_id: leo.id });
    expect(await lastAuthorOf(conversationId)).toBe(leo.id);
  });

  it("lets the responder follow up on his own unanswered message", async () => {
    await signInAs(leo);

    expect(await replyToConversation(conversationId, "Tu as pu essayer ?")).toMatchObject({
      ok: true,
    });
  });

  it("refuses the user, even in her own conversation", async () => {
    await signInAs(camille);

    expect(await replyToConversation(conversationId, "Je me réponds")).toEqual({
      ok: false,
      error: "Tu ne peux pas faire cette action.",
    });
    const conversation = await conversationOf(conversationId);
    expect(conversation?.messages.map((m) => m.body)).not.toContain("Je me réponds");
  });

  it("refuses a conversation that does not exist", async () => {
    await signInAs(leo);

    expect(
      await replyToConversation("00000000-0000-4000-8000-000000000000", "Bonjour"),
    ).toEqual({ ok: false, error: "Cette conversation n’existe pas." });
  });

  it("refuses an empty reply", async () => {
    await signInAs(leo);

    expect(await replyToConversation(conversationId, " ")).toEqual({
      ok: false,
      error: "Ton message est vide.",
    });
  });

  it("asks to sign in again without a session", async () => {
    signOutOfJar();

    expect(await replyToConversation(conversationId, "Bonjour")).toEqual({
      ok: false,
      error: "Ta session a expiré. Reconnecte-toi.",
    });
  });
});

describe("markConversationRead", () => {
  let conversationId: string;

  beforeAll(async () => {
    await signInAs(camille);
    const result = await createConversation("Une question à lire");
    if (!result.ok) throw new Error(result.error);
    conversationId = result.id;
  });

  async function readersOf(id: string) {
    const { data, error } = await admin
      .from("conversation_reads")
      .select("participant_id")
      .eq("conversation_id", id);
    if (error !== null) throw new Error(`Reading the reads failed: ${error.message}`);
    return data.map((row) => row.participant_id).sort();
  }

  it("records the responder's read, then the user's", async () => {
    await signInAs(leo);
    expect(await markConversationRead(conversationId)).toEqual({ ok: true });

    await signInAs(camille);
    expect(await markConversationRead(conversationId)).toEqual({ ok: true });

    expect(await readersOf(conversationId)).toEqual([camille.id, leo.id].sort());
  });

  it("hides the conversation from another account", async () => {
    await signInAs(sacha);

    expect(await markConversationRead(conversationId)).toEqual({
      ok: false,
      error: "Cette conversation n’existe pas.",
    });
  });

  it("refuses an identifier that is not a conversation id", async () => {
    await signInAs(camille);

    expect(await markConversationRead("pas-un-uuid")).toEqual({
      ok: false,
      error: "Cette conversation n’existe pas.",
    });
  });

  it("asks to sign in again without a session", async () => {
    signOutOfJar();

    expect(await markConversationRead(conversationId)).toEqual({
      ok: false,
      error: "Ta session a expiré. Reconnecte-toi.",
    });
  });
});

describe("hideConversation and showConversation", () => {
  let answered: string;
  let toAnswer: string;

  beforeAll(async () => {
    await signInAs(camille);
    const first = await createConversation("Quel budget pour un vélo ?");
    const second = await createConversation("Comment préparer un entretien ?");
    if (!first.ok || !second.ok) throw new Error("Test setup failed: conversation not created");
    answered = first.id;
    toAnswer = second.id;
    await signInAs(leo);
    const reply = await replyToConversation(answered, "Autour de 500 €.");
    if (!reply.ok) throw new Error("Test setup failed: reply not sent");
  });

  async function isHidden(id: string) {
    const { count, error } = await admin
      .from("hidden_conversations")
      .select("conversation_id", { count: "exact", head: true })
      .eq("conversation_id", id);
    if (error !== null) throw new Error(`Reading the hidden rows failed: ${error.message}`);
    return count === 1;
  }

  it("hides an answered conversation, twice without error, then shows it", async () => {
    await signInAs(leo);

    expect(await hideConversation(answered)).toEqual({ ok: true });
    expect(await hideConversation(answered)).toEqual({ ok: true });
    expect(await isHidden(answered)).toBe(true);

    expect(await showConversation(answered)).toEqual({ ok: true });
    expect(await isHidden(answered)).toBe(false);
  });

  it("refuses to hide a conversation to answer", async () => {
    await signInAs(leo);

    expect(await hideConversation(toAnswer)).toEqual({
      ok: false,
      error: expect.stringContaining("attend ta réponse"),
    });
    expect(await isHidden(toAnswer)).toBe(false);
  });

  it("refuses both to the user, even on her own conversation", async () => {
    await signInAs(leo);
    await hideConversation(answered);
    await signInAs(camille);

    expect(await hideConversation(answered)).toEqual({ ok: false, error: expect.any(String) });
    expect(await showConversation(answered)).toEqual({ ok: false, error: expect.any(String) });
    expect(await isHidden(answered)).toBe(true);
  });

  it("answers an id that is not one as a missing conversation", async () => {
    await signInAs(leo);

    expect(await hideConversation("not-an-id")).toEqual({
      ok: false,
      error: expect.stringContaining("n’existe pas"),
    });
  });
});

describe("editMessage and messageVersions", () => {
  let conversationId: string;
  let camilleMessage: string;
  let leoMessage: string;

  beforeAll(async () => {
    await signInAs(camille);
    const created = await createConversation("Quel budget ?");
    if (!created.ok) throw new Error("Test setup failed: conversation not created");
    conversationId = created.id;
    const first = await admin.from("messages").select("id").eq("conversation_id", conversationId).single();
    if (first.error !== null) throw new Error(`Test setup failed: ${first.error.message}`);
    camilleMessage = first.data.id;
    await signInAs(leo);
    const reply = await replyToConversation(conversationId, "Autour de 500 €.");
    if (!reply.ok) throw new Error("Test setup failed: reply not sent");
    leoMessage = reply.id;
  });

  async function messageOf(id: string) {
    const { data, error } = await admin.from("messages").select("body, edited_at").eq("id", id).single();
    if (error !== null) throw new Error(`Reading the message failed: ${error.message}`);
    return data;
  }

  async function lastMessageOf(id: string) {
    const { data, error } = await admin
      .from("conversations")
      .select("last_message_at, last_message_author_id")
      .eq("id", id)
      .single();
    if (error !== null) throw new Error(`Reading the conversation failed: ${error.message}`);
    return data;
  }

  it("edits the caller's message and keeps the previous body as a version", async () => {
    const before = await lastMessageOf(conversationId);
    await signInAs(camille);

    expect(await editMessage(camilleMessage, "Quel budget pour un vélo de ville ?")).toEqual({ ok: true });

    expect(await messageOf(camilleMessage)).toEqual({
      body: "Quel budget pour un vélo de ville ?",
      edited_at: expect.any(String),
    });
    expect(await lastMessageOf(conversationId)).toEqual(before);
    expect(await messageVersions(camilleMessage)).toEqual({
      ok: true,
      versions: [{ id: expect.any(String), body: "Quel budget ?", replacedAt: expect.any(String) }],
    });
  });

  it("lets the other participant read the versions, newest first", async () => {
    await signInAs(leo);
    expect(await editMessage(leoMessage, "Autour de 600 €.")).toEqual({ ok: true });
    expect(await editMessage(leoMessage, "Entre 500 et 600 €.")).toEqual({ ok: true });

    await signInAs(camille);
    const result = await messageVersions(leoMessage);

    expect(result.ok && result.versions.map((v) => v.body)).toEqual(["Autour de 600 €.", "Autour de 500 €."]);
  });

  it("refuses the other participant's message, and changes nothing", async () => {
    await signInAs(camille);

    expect(await editMessage(leoMessage, "Rien.")).toEqual({
      ok: false,
      error: expect.stringContaining("tes propres messages"),
    });
    expect((await messageOf(leoMessage)).body).toBe("Entre 500 et 600 €.");
  });

  it("applies the same rules as sending", async () => {
    await signInAs(camille);

    expect(await editMessage(camilleMessage, "  \n ")).toEqual({ ok: false, error: "Ton message est vide." });
    expect(await editMessage(camilleMessage, "a".repeat(10_001))).toEqual({
      ok: false,
      error: expect.stringContaining("dépasse"),
    });
  });

  it("shows another account neither the message nor its versions", async () => {
    await signInAs(sacha);

    expect(await editMessage(camilleMessage, "Rien.")).toMatchObject({ ok: false });
    expect(await messageVersions(camilleMessage)).toEqual({ ok: true, versions: [] });
  });

  it("asks to sign in again without a session", async () => {
    await signOutOfJar();

    expect(await editMessage(camilleMessage, "Rien.")).toEqual({
      ok: false,
      error: expect.stringContaining("session"),
    });
  });
});

describe("renameConversation, archiveConversation, unarchiveConversation", () => {
  let conversationId: string;

  beforeAll(async () => {
    await signInAs(camille);
    const created = await createConversation("Quel vélo choisir ?");
    if (!created.ok) throw new Error("Test setup failed: conversation not created");
    conversationId = created.id;
  });

  async function stateOf(id: string) {
    const { data, error } = await admin.from("conversations").select("title, archived_at").eq("id", id).single();
    if (error !== null) throw new Error(`Reading the conversation failed: ${error.message}`);
    return { title: data.title, archived: data.archived_at !== null };
  }

  it("lets both participants rename, trimmed", async () => {
    await signInAs(camille);
    expect(await renameConversation(conversationId, "  Vélo de ville  ")).toEqual({ ok: true });
    expect((await stateOf(conversationId)).title).toBe("Vélo de ville");

    await signInAs(leo);
    expect(await renameConversation(conversationId, "Budget vélo")).toEqual({ ok: true });
    expect((await stateOf(conversationId)).title).toBe("Budget vélo");
  });

  it("refuses an empty or too long title", async () => {
    await signInAs(camille);

    expect(await renameConversation(conversationId, "  ")).toEqual({ ok: false, error: "Le titre est vide." });
    expect(await renameConversation(conversationId, "a".repeat(101))).toEqual({
      ok: false,
      error: expect.stringContaining("dépasse"),
    });
    expect((await stateOf(conversationId)).title).toBe("Budget vélo");
  });

  it("refuses another account, as a missing conversation", async () => {
    await signInAs(sacha);

    expect(await renameConversation(conversationId, "Piraté")).toEqual({
      ok: false,
      error: expect.stringContaining("n’existe pas"),
    });
    expect(await archiveConversation(conversationId)).toMatchObject({ ok: false });
    expect(await stateOf(conversationId)).toEqual({ title: "Budget vélo", archived: false });
  });

  it("lets the user archive and unarchive her conversation", async () => {
    await signInAs(camille);

    expect(await archiveConversation(conversationId)).toEqual({ ok: true });
    expect((await stateOf(conversationId)).archived).toBe(true);
    expect(await unarchiveConversation(conversationId)).toEqual({ ok: true });
    expect((await stateOf(conversationId)).archived).toBe(false);
  });

  it("refuses the archive to the responder", async () => {
    await signInAs(leo);

    expect(await archiveConversation(conversationId)).toEqual({
      ok: false,
      error: expect.stringContaining("ne peux pas"),
    });
    expect((await stateOf(conversationId)).archived).toBe(false);
  });

  it("refuses to unarchive to the responder and to another account", async () => {
    await signInAs(camille);
    expect(await archiveConversation(conversationId)).toEqual({ ok: true });

    await signInAs(leo);
    expect(await unarchiveConversation(conversationId)).toEqual({
      ok: false,
      error: expect.stringContaining("ne peux pas"),
    });
    await signInAs(sacha);
    expect(await unarchiveConversation(conversationId)).toEqual({
      ok: false,
      error: expect.stringContaining("n’existe pas"),
    });
    expect((await stateOf(conversationId)).archived).toBe(true);

    await signInAs(camille);
    expect(await unarchiveConversation(conversationId)).toEqual({ ok: true });
  });

  it("refuses the name of the empty screen as a title", async () => {
    await signInAs(camille);

    expect(await renameConversation(conversationId, "Nouvelle conversation")).toMatchObject({ ok: false });
    expect((await stateOf(conversationId)).title).toBe("Budget vélo");
  });

  it("answers an id that is not one as a missing conversation", async () => {
    await signInAs(camille);

    expect(await renameConversation("not-an-id", "Titre")).toMatchObject({ ok: false });
    expect(await unarchiveConversation("not-an-id")).toMatchObject({ ok: false });
  });

  it("asks to sign in again without a session", async () => {
    await signOutOfJar();

    for (const result of [
      await renameConversation(conversationId, "Titre"),
      await archiveConversation(conversationId),
      await unarchiveConversation(conversationId),
      await deleteConversation(conversationId),
    ]) {
      expect(result).toEqual({ ok: false, error: expect.stringContaining("session") });
    }
    expect(await stateOf(conversationId)).toEqual({ title: "Budget vélo", archived: false });
  });
});

describe("deleteConversation", () => {
  let conversationId: string;

  beforeAll(async () => {
    await signInAs(camille);
    const created = await createConversation("Comment me préparer à un entretien ?");
    if (!created.ok) throw new Error("Test setup failed: conversation not created");
    conversationId = created.id;
    await signInAs(leo);
    const reply = await replyToConversation(conversationId, "Relis l'offre.");
    if (!reply.ok) throw new Error("Test setup failed: reply not sent");
  });

  async function rowsOf(id: string) {
    const [conversations, messages] = await Promise.all([
      admin.from("conversations").select("id", { count: "exact", head: true }).eq("id", id),
      admin.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", id),
    ]);
    if (conversations.error !== null || messages.error !== null) throw new Error("Counting rows failed");
    return { conversations: conversations.count, messages: messages.count };
  }

  it("refuses the responder and another account", async () => {
    await signInAs(leo);
    expect(await deleteConversation(conversationId)).toEqual({
      ok: false,
      error: expect.stringContaining("ne peux pas"),
    });
    await signInAs(sacha);
    expect(await deleteConversation(conversationId)).toEqual({
      ok: false,
      error: expect.stringContaining("n’existe pas"),
    });

    expect(await rowsOf(conversationId)).toEqual({ conversations: 1, messages: 2 });
  });

  it("deletes the user's conversation with its messages", async () => {
    await signInAs(camille);

    expect(await deleteConversation(conversationId)).toEqual({ ok: true });
    expect(await rowsOf(conversationId)).toEqual({ conversations: 0, messages: 0 });
  });

  it("answers an id that is not one as a missing conversation", async () => {
    await signInAs(camille);

    expect(await deleteConversation("not-an-id")).toEqual({
      ok: false,
      error: expect.stringContaining("n’existe pas"),
    });
  });

  it("answers a second delete as a missing conversation", async () => {
    await signInAs(camille);

    expect(await deleteConversation(conversationId)).toEqual({
      ok: false,
      error: expect.stringContaining("n’existe pas"),
    });
  });
});
