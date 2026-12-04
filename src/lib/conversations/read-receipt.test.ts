import { describe, expect, it } from "vitest";

import { readReceiptFor } from "./read-receipt";

const messages = [
  { id: "1", createdAt: "2026-12-04T10:00:00Z", mine: true },
  { id: "2", createdAt: "2026-12-04T10:05:00Z", mine: false },
  { id: "3", createdAt: "2026-12-04T10:10:00Z", mine: true },
];

describe("readReceiptFor", () => {
  it("marks the viewer's last message once the other has read past it", () => {
    expect(readReceiptFor(messages, "2026-12-04T10:10:01Z")).toBe("3");
  });

  it("counts a read at the very time of the message", () => {
    expect(readReceiptFor(messages, "2026-12-04T10:10:00Z")).toBe("3");
  });

  it("shows nothing while the other has not read it yet", () => {
    expect(readReceiptFor(messages, "2026-12-04T10:09:00Z")).toBeNull();
  });

  it("shows nothing when the other never read the conversation", () => {
    expect(readReceiptFor(messages, null)).toBeNull();
  });

  it("shows nothing when the viewer wrote nothing", () => {
    expect(readReceiptFor([{ id: "2", createdAt: "2026-12-04T10:05:00Z", mine: false }], "2026-12-05T00:00:00Z")).toBeNull();
  });
});
