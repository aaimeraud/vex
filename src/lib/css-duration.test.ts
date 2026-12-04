import { describe, expect, it } from "vitest";

import { durationMs } from "./css-duration";

describe("durationMs", () => {
  it("reads milliseconds and seconds as the browser writes them", () => {
    expect(durationMs("28ms")).toBe(28);
    expect(durationMs(" .52s ")).toBe(520);
    expect(durationMs("1.2s")).toBe(1200);
  });

  it("says null for anything else, so the caller picks its fallback", () => {
    expect(durationMs("")).toBeNull();
    expect(durationMs("fast")).toBeNull();
    expect(durationMs("12px")).toBeNull();
  });
});
