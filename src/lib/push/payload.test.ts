import { describe, expect, it } from "vitest";

import { messageNotification, testNotification } from "./payload";

const origin = "https://vex.example";
const id = "6f1c0d52-6a8e-4b8f-9d0e-3a1c2b4d5e6f";

describe("messageNotification", () => {
  it("builds a Declarative Web Push message for the conversation", () => {
    expect(
      messageNotification({
        origin,
        conversationId: id,
        title: "Lire un fichier",
        body: "## Lire un **fichier**\nEn Rust, si possible.",
        newConversation: false,
        badge: 3,
      }),
    ).toEqual({
      web_push: 8030,
      notification: {
        title: "Lire un fichier",
        body: "Lire un fichier En Rust, si possible.",
        navigate: `https://vex.example/admin/c/${id}`,
        tag: id,
        lang: "fr",
        dir: "ltr",
        silent: false,
        app_badge: "3",
      },
    });
  });

  it("titles the first message of a conversation « Nouvelle conversation »", () => {
    const message = messageNotification({
      origin,
      conversationId: id,
      title: "Lire un fichier",
      body: "Lire un fichier",
      newConversation: true,
      badge: 1,
    });
    expect(message.notification.title).toBe("Nouvelle conversation");
  });

  it("keeps the preview to about 120 characters of plain text", () => {
    const message = messageNotification({
      origin,
      conversationId: id,
      title: "Long",
      body: "mot ".repeat(100),
      newConversation: false,
      badge: 1,
    });
    expect(message.notification.body.length).toBeLessThanOrEqual(120);
  });

  it("never leaves the body empty", () => {
    const message = messageNotification({
      origin,
      conversationId: id,
      title: "Code",
      body: "```\n```",
      newConversation: false,
      badge: 1,
    });
    expect(message.notification.body).toBe("Nouveau message");
  });
});

describe("testNotification", () => {
  it("opens the inbox and keeps the badge", () => {
    expect(testNotification(origin, 0).notification).toMatchObject({
      title: "Vex",
      navigate: "https://vex.example/admin",
      tag: "test",
      app_badge: "0",
    });
  });
});
