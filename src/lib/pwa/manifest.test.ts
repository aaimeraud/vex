import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MANIFEST_COLORS, webManifest } from "./manifest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

function token(name: string): string | undefined {
  return new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, "i").exec(css)?.[1];
}

describe("webManifest", () => {
  it("installs as Vex, full screen, in French, from the home page", () => {
    expect(webManifest()).toMatchObject({
      name: "Vex",
      display: "standalone",
      start_url: "/",
      lang: "fr",
      dir: "ltr",
    });
  });

  it("takes its colours from the tokens", () => {
    expect(MANIFEST_COLORS.background).toBe(token("--palette-cream"));
    expect(MANIFEST_COLORS.theme).toBe(token("--palette-cream"));
  });

  it("offers a 192 px, a 512 px and a maskable icon", () => {
    const icons = webManifest().icons ?? [];
    expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual([
      "192x192 any",
      "512x512 any",
      "512x512 maskable",
    ]);
  });
});
