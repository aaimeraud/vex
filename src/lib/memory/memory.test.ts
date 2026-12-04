import { describe, expect, it } from "vitest";

import { MEMORY_MAX_LENGTH, memoryLength, validateMemory } from "./memory";

describe("validateMemory", () => {
  it("keeps the note as written, spaces and empty lines included", () => {
    expect(validateMemory("  Aime le vélo.\n\n")).toEqual({ ok: true, content: "  Aime le vélo.\n\n" });
    expect(validateMemory("")).toEqual({ ok: true, content: "" });
  });

  it("counts characters as PostgreSQL does (code points), not UTF-16 units", () => {
    expect(memoryLength("🌸é")).toBe(2);
    expect(validateMemory("🌸".repeat(MEMORY_MAX_LENGTH)).ok).toBe(true);
  });

  it("refuses a note over 50 000 characters, in French", () => {
    const result = validateMemory("a".repeat(MEMORY_MAX_LENGTH + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("50");
  });
});
