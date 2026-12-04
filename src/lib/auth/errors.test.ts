import { describe, expect, it } from "vitest";

import { GENERIC_AUTH_ERROR, translateAuthError } from "./errors";

describe("translateAuthError", () => {
  it("explains invalid credentials without saying which field is wrong", () => {
    expect(translateAuthError("invalid_credentials")).toBe(
      "E-mail ou mot de passe incorrect.",
    );
  });

  it("asks to wait when Supabase rate-limits the sign-in", () => {
    expect(translateAuthError("over_request_rate_limit")).toMatch(/Trop de tentatives/);
  });

  it("falls back to a generic message for an unknown code", () => {
    expect(translateAuthError("some_future_code")).toBe(GENERIC_AUTH_ERROR);
  });

  it("falls back to the generic message when there is no code", () => {
    expect(translateAuthError(undefined)).toBe(GENERIC_AUTH_ERROR);
  });

  it("returns French text with French typography", () => {
    // Narrow no-break space before the final punctuation, curly apostrophe.
    expect(translateAuthError("over_request_rate_limit")).not.toMatch(/ [!?;]|'/);
  });
});
