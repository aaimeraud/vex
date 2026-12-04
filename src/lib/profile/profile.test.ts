import { describe, expect, it } from "vitest";

import {
  AVATAR_MAX_BYTES,
  avatarUrl,
  checkAvatarFile,
  initialOf,
  squareCrop,
  validateDisplayName,
  validateNewPassword,
} from "./profile";

describe("validateDisplayName", () => {
  it("keeps a name of 1 to 40 characters, without the spaces around it", () => {
    expect(validateDisplayName("  Camille ")).toEqual({ ok: true, value: "Camille" });
    expect(validateDisplayName("é".repeat(40))).toMatchObject({ ok: true });
  });

  it("refuses an empty name, spaces only, or more than 40 characters, in French", () => {
    for (const name of ["", "   ", "é".repeat(41)]) {
      const result = validateDisplayName(name);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/prénom/);
    }
  });

  it("counts characters as PostgreSQL does (code points)", () => {
    expect(validateDisplayName("🌺".repeat(40)).ok).toBe(true);
  });
});

describe("checkAvatarFile", () => {
  it("accepts JPEG, PNG, WebP and HEIC up to 5 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]) {
      expect(checkAvatarFile({ name: "photo", type, size: 1000 })).toBeNull();
    }
    expect(checkAvatarFile({ name: "photo.jpg", type: "image/jpeg", size: AVATAR_MAX_BYTES })).toBeNull();
  });

  it("recognises a HEIC photo by its name when the browser gives no type", () => {
    expect(checkAvatarFile({ name: "IMG_0042.HEIC", type: "", size: 1000 })).toBeNull();
  });

  it("explains in French what is wrong", () => {
    expect(checkAvatarFile({ name: "photo.gif", type: "image/gif", size: 1000 })).toMatch(/JPEG/);
    expect(checkAvatarFile({ name: "photo.jpg", type: "image/jpeg", size: AVATAR_MAX_BYTES + 1 })).toMatch(/5 Mo/);
  });
});

describe("avatarUrl", () => {
  const base = "https://projet.supabase.co";

  it("points to the public file, with the profile's last change as a version", () => {
    expect(avatarUrl(base, "abc/avatar.webp", "2026-12-04T10:00:00.000Z")).toBe(
      `${base}/storage/v1/object/public/avatars/abc/avatar.webp?v=${Date.parse("2026-12-04T10:00:00.000Z")}`,
    );
  });

  it("changes when the profile changes, so the cache never shows the old photo", () => {
    const before = avatarUrl(base, "abc/avatar.webp", "2026-12-04T10:00:00Z");
    const after = avatarUrl(base, "abc/avatar.webp", "2026-12-04T10:05:00Z");
    expect(after).not.toBe(before);
  });

  it("is null without a photo", () => {
    expect(avatarUrl(base, null, "2026-12-04T10:00:00Z")).toBeNull();
  });
});

describe("initialOf", () => {
  it("takes the first letter, in capitals, accents and emoji included", () => {
    expect(initialOf("camille")).toBe("C");
    expect(initialOf("  élodie")).toBe("É");
    expect(initialOf("🌺 Léo")).toBe("🌺");
  });

  it("falls back to a neutral mark without a name", () => {
    expect(initialOf("")).toBe("·");
  });
});

describe("validateNewPassword", () => {
  it("asks for at least 12 characters", () => {
    expect(validateNewPassword("ancien-mot-de-passe", "court")).toMatch(/12/);
    expect(validateNewPassword("ancien-mot-de-passe", "un-nouveau-mot")).toBeNull();
  });

  it("refuses the same password as before", () => {
    expect(validateNewPassword("meme-mot-de-passe", "meme-mot-de-passe")).toMatch(/différent/);
  });
});

describe("squareCrop", () => {
  it("keeps the centred square of a landscape or portrait photo", () => {
    expect(squareCrop(4000, 3000)).toEqual({ x: 500, y: 0, side: 3000 });
    expect(squareCrop(3000, 4000)).toEqual({ x: 0, y: 500, side: 3000 });
    expect(squareCrop(256, 256)).toEqual({ x: 0, y: 0, side: 256 });
  });
});
