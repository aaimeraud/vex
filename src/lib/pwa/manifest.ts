import type { MetadataRoute } from "next";

// A manifest is JSON: it cannot read CSS variables. These are copies of the
// tokens named beside them, kept equal by manifest.test.ts.
export const MANIFEST_COLORS = {
  /** --palette-cream: the splash screen while the app opens. */
  background: "#f3ece0",
  /** --palette-cream: the title bar of the installed app. */
  theme: "#f3ece0",
} as const;

/** The name under the icon and in the tab; the description, for both too. */
export const APP_NAME = "Vex";
export const APP_DESCRIPTION = "Pose tes questions, un humain te répond.";

/** Every icon, as public/icons holds them (see scripts/generate-icons.ts). */
export const ICONS = {
  favicon: "/icons/favicon.svg",
  favicon32: "/icons/favicon-32.png",
  apple: "/icons/apple-touch-icon.png",
  any192: "/icons/icon-192.png",
  any512: "/icons/icon-512.png",
  maskable512: "/icons/maskable-512.png",
} as const;

/** The web app manifest, served at /manifest.webmanifest. */
export function webManifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    lang: "fr",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: MANIFEST_COLORS.background,
    theme_color: MANIFEST_COLORS.theme,
    icons: [
      { src: ICONS.any192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: ICONS.any512, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: ICONS.maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
