import { describe, expect, it } from "vitest";

import { conversationEvent, messageEvent } from "./events";

const message = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  conversation_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  author_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  body: "Bonjour",
  created_at: "2026-12-04T10:00:00Z",
};

const conversation = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  owner_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  title: "Lire un fichier",
  created_at: "2026-12-04T10:00:00Z",
  last_message_at: "2026-12-04T10:00:00Z",
  last_message_author_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
};

const meta = { schema: "public", commit_timestamp: "2026-12-04T10:00:00Z", errors: [] };

describe("messageEvent", () => {
  it("turns an insert into a message event", () => {
    expect(
      messageEvent({ ...meta, table: "messages", eventType: "INSERT", new: message, old: {} }),
    ).toEqual({ kind: "message", change: "insert", message });
  });

  it("turns an update into a message event", () => {
    expect(
      messageEvent({ ...meta, table: "messages", eventType: "UPDATE", new: message, old: {} }),
    ).toEqual({ kind: "message", change: "update", message });
  });

  it("ignores a delete: messages are never deleted on their own", () => {
    expect(
      messageEvent({ ...meta, table: "messages", eventType: "DELETE", new: {}, old: { id: message.id } }),
    ).toBeNull();
  });
});

describe("conversationEvent", () => {
  it("turns an insert or an update into a conversation event", () => {
    expect(
      conversationEvent({ ...meta, table: "conversations", eventType: "INSERT", new: conversation, old: {} }),
    ).toEqual({ kind: "conversation", change: "insert", conversation });
  });

  it("keeps only the id of a deleted conversation", () => {
    expect(
      conversationEvent({
        ...meta,
        table: "conversations",
        eventType: "DELETE",
        new: {},
        old: { id: conversation.id },
      }),
    ).toEqual({ kind: "conversation-deleted", id: conversation.id });
  });

  it("ignores a delete without an id", () => {
    expect(
      conversationEvent({ ...meta, table: "conversations", eventType: "DELETE", new: {}, old: {} }),
    ).toBeNull();
  });
});
