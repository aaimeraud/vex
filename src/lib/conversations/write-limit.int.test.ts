import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  type TestParticipant,
} from "../../../test/participants";

import { createConversation, editMessage, sendMessage } from "./actions";

// The trigger's rule is tested in pgTAP (write_limit.test.sql); here, that
// the Server Actions say it in French. Camille gets her own account: the
// limit counts per participant.
let camille: TestParticipant;

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
});

afterAll(async () => {
  await deleteTestParticipant(camille);
});

describe("the write limit", () => {
  it("refuses the 31st write in a minute, edits included, with a French message", async () => {
    await signInAs(camille);
    const created = await createConversation("Premier message");
    if (!created.ok) throw new Error(created.error);
    for (let i = 2; i <= 30; i += 1) {
      const sent = await sendMessage(created.id, `Message ${i}`);
      if (!sent.ok) throw new Error(`write ${i}: ${sent.error}`);
    }

    expect(await sendMessage(created.id, "Un de trop")).toEqual({
      ok: false,
      error: "Trop de messages, réessaie dans un instant.",
    });

    const { data, error } = await createAdminClient()
      .from("messages")
      .select("id")
      .eq("conversation_id", created.id)
      .limit(1)
      .single();
    if (error !== null) throw new Error(`loading a message failed: ${error.message}`);
    expect(await editMessage(data.id, "Modifié")).toEqual({
      ok: false,
      error: "Trop de messages, réessaie dans un instant.",
    });
  });
});
