import { describe, expect, it } from "vitest";

import {
  TYPING_SEND_INTERVAL_MS,
  TYPING_TTL_MS,
  receiveTyping,
  typingSender,
  typingSignal,
  typingTopic,
  whoIsTyping,
  type TypingState,
} from "./typing";

const CONVERSATION = "0b5d4f3e-1c2a-4b6d-9e8f-7a6b5c4d3e2f";
const LEO = "11111111-1111-1111-1111-111111111111";

function sender() {
  const sent: boolean[] = [];
  let now = 0;
  const draft = typingSender((typing) => sent.push(typing), () => now);
  return { sent, draft, advance: (ms: number) => (now += ms) };
}

describe("typingTopic", () => {
  it("names the private channel of a conversation", () => {
    expect(typingTopic(CONVERSATION)).toBe(`typing:${CONVERSATION}`);
  });
});

describe("typingSender", () => {
  it("sends at most one event every 2 s while typing", () => {
    const { sent, draft, advance } = sender();
    draft("B");
    draft("Bo");
    advance(TYPING_SEND_INTERVAL_MS - 1);
    draft("Bon");
    expect(sent).toEqual([true]);

    advance(1);
    draft("Bonj");
    expect(sent).toEqual([true, true]);
  });

  it("says it stopped once the draft is empty, sent or erased", () => {
    const { sent, draft } = sender();
    draft("Bonjour");
    draft("");
    expect(sent).toEqual([true, false]);
  });

  it("stays quiet when nothing was typed", () => {
    const { sent, draft } = sender();
    draft("");
    draft("   ");
    expect(sent).toEqual([]);
  });

  it("starts again at once after a stop", () => {
    const { sent, draft } = sender();
    draft("Oui");
    draft("");
    draft("N");
    expect(sent).toEqual([true, false, true]);
  });
});

describe("receiveTyping and whoIsTyping", () => {
  const empty: TypingState = new Map();

  it("shows who types until the signal expires", () => {
    const state = receiveTyping(empty, CONVERSATION, { participantId: LEO, typing: true }, 1_000);
    expect(whoIsTyping(state, CONVERSATION, 1_000 + TYPING_TTL_MS - 1)).toBe(LEO);
    expect(whoIsTyping(state, CONVERSATION, 1_000 + TYPING_TTL_MS)).toBeNull();
  });

  it("forgets at once when the other stops", () => {
    const typing = receiveTyping(empty, CONVERSATION, { participantId: LEO, typing: true }, 0);
    const stopped = receiveTyping(typing, CONVERSATION, { participantId: LEO, typing: false }, 10);
    expect(whoIsTyping(stopped, CONVERSATION, 10)).toBeNull();
  });

  it("knows nothing of another conversation", () => {
    const state = receiveTyping(empty, CONVERSATION, { participantId: LEO, typing: true }, 0);
    expect(whoIsTyping(state, "another", 0)).toBeNull();
  });

  it("does not change the state it is given", () => {
    receiveTyping(empty, CONVERSATION, { participantId: LEO, typing: true }, 0);
    expect(empty.size).toBe(0);
  });
});

describe("the signal from the network", () => {
  it("ignores a payload that is not a typing signal", () => {
    expect(typingSignal({ participantId: LEO, typing: true })).toEqual({ participantId: LEO, typing: true });
    expect(typingSignal({ participantId: 3, typing: true })).toBeNull();
    expect(typingSignal(null)).toBeNull();
  });
});
