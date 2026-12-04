import { describe, expect, it } from "vitest";

import { inboxSections, isResponder, turnOf, type InboxConversation } from "./inbox";

const CAMILLE = "22222222-2222-2222-2222-222222222222";
const LEO = "11111111-1111-1111-1111-111111111111";

function conversation(id: string, lastAuthor: string | null): InboxConversation {
  return { id, ownerId: CAMILLE, lastMessageAuthorId: lastAuthor };
}

describe("turnOf", () => {
  it("is to answer when the owner wrote the last message", () => {
    expect(turnOf(conversation("a", CAMILLE))).toBe("to-answer");
  });

  it("is answered when the responder wrote the last message", () => {
    expect(turnOf(conversation("a", LEO))).toBe("answered");
  });

  // The author's account was deleted (on delete set null): nobody waits on it.
  it("is answered when the last author is unknown", () => {
    expect(turnOf(conversation("a", null))).toBe("answered");
  });
});

describe("inboxSections", () => {
  it("splits the list and keeps its order (newest first)", () => {
    const list = [
      conversation("1", CAMILLE),
      conversation("2", LEO),
      conversation("3", CAMILLE),
      conversation("4", LEO),
    ];
    const { toAnswer, answered } = inboxSections(list);
    expect(toAnswer.map((c) => c.id)).toEqual(["1", "3"]);
    expect(answered.map((c) => c.id)).toEqual(["2", "4"]);
  });
});

describe("isResponder", () => {
  it("is true for someone other than the owner", () => {
    expect(isResponder(LEO, CAMILLE)).toBe(true);
  });

  it("is false for the owner", () => {
    expect(isResponder(CAMILLE, CAMILLE)).toBe(false);
  });

  // A deleted author is nobody: no "Vous :", no follow-up.
  it("is false for an unknown author", () => {
    expect(isResponder(null, CAMILLE)).toBe(false);
  });
});
