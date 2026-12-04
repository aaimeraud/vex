import { describe, expect, it } from "vitest";

import { MESSAGE_MAX_LENGTH, validateMessageBody } from "./message";

describe("validateMessageBody", () => {
  it("accepts a message and keeps it as written", () => {
    expect(validateMessageBody("  Bonjour\n")).toEqual({ ok: true, body: "  Bonjour\n" });
  });

  it("refuses an empty message or one made of spaces", () => {
    expect(validateMessageBody("")).toMatchObject({ ok: false });
    const result = validateMessageBody(" \n\t ");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/vide/);
  });

  it("trims the same spaces as the database check (space, tab, line breaks)", () => {
    // btrim(body, E' \t\n\r') in the migration: a non-breaking space is
    // content for PostgreSQL, so it must be for the action too.
    expect(validateMessageBody("\u00a0").ok).toBe(true);
    expect(validateMessageBody(" \t\r\n").ok).toBe(false);
  });

  it("accepts exactly the maximum length and refuses one character more", () => {
    expect(validateMessageBody("a".repeat(MESSAGE_MAX_LENGTH)).ok).toBe(true);
    const result = validateMessageBody("a".repeat(MESSAGE_MAX_LENGTH + 1));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/10 000 caractères/);
  });

  it("counts characters like PostgreSQL, not UTF-16 units", () => {
    // An emoji is one character for char_length(), two units for .length.
    expect(validateMessageBody("😀".repeat(MESSAGE_MAX_LENGTH)).ok).toBe(true);
  });
});
