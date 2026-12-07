// Generates the app's icons from the Icon Composer source in vex-assets.
//
//   node scripts/generate-icons.ts ../vex-assets
//
// macOS only: `sips` rasterises the SVG. The iOS exports in vex-assets are
// not used as they are: their corners are rounded and transparent, and iOS
// would fill them in black on the home screen. So the icon is rebuilt full
// bleed from icon.json (the gradient, the logo's scale and offset), and each
// platform rounds it its own way. See content/docs/pwa.mdx.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const assets = process.argv[2];
if (assets === undefined) {
  console.error("usage: node scripts/generate-icons.ts <path to vex-assets>");
  process.exit(1);
}

// Icon Composer draws on a 1024 pt canvas.
const CANVAS = 1024;
// The logo's SVG viewBox is 600 × 600.
const LOGO_BOX = 600;
// Sampled from the iOS Default export: the top of the gradient, its end
// (reached at 70 % of the height) and the letters.
const GRADIENT_TOP = "#e5e5e4";
const GRADIENT_END = "#9d0004";
const LETTERS = "#f9f0df";
// A maskable icon may be cropped to the circle of the central 80 %: the
// letters shrink until the whole word fits inside it.
const MASKABLE_SCALE = 0.55;
// The letters run from y 265 to 371 in the logo's viewBox: their middle, to
// centre the word in the maskable icon.
const WORD_MIDDLE = 318;

type Position = { scale: number; "translation-in-points": [number, number] };

const iconDir = join(resolve(assets), "vex-icon.icon");
// Only the fields read below; a wrong file fails on the checks that follow.
const config = JSON.parse(readFileSync(join(iconDir, "icon.json"), "utf8")) as {
  groups?: { layers?: { position?: Position }[] }[];
};
const position = config.groups?.[0]?.layers?.[0]?.position;
if (position === undefined) throw new Error("icon.json: no logo layer found");
const {
  scale,
  "translation-in-points": [dx, dy],
} = position;

const logo = readFileSync(join(iconDir, "Assets", "vex-logo.svg"), "utf8");
const logoPath = /<path[^>]*\sd="([^"]+)"/.exec(logo)?.[1];
if (logoPath === undefined) throw new Error("vex-logo.svg: no path found");

/**
 * The full-bleed icon as SVG. `maskable` shrinks the word and centres it;
 * `radius` rounds the corners.
 */
function iconSvg({ maskable = false, radius = 0 }: { maskable?: boolean; radius?: number } = {}): string {
  const centre = CANVAS / 2;
  const size = maskable ? scale * MASKABLE_SCALE : scale;
  // Icon Composer centres the layer, scales it, then offsets it.
  const [x, y] = maskable ? [dx * MASKABLE_SCALE, (LOGO_BOX / 2 - WORD_MIDDLE) * size] : [dx, dy];
  const letters = `translate(${centre + x} ${centre + y}) scale(${size}) translate(${-LOGO_BOX / 2} ${-LOGO_BOX / 2})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS}" height="${CANVAS}" viewBox="0 0 ${CANVAS} ${CANVAS}">
  <defs>
    <linearGradient id="fill" x1="0" y1="0" x2="0" y2="0.7">
      <stop offset="0" stop-color="${GRADIENT_TOP}"/>
      <stop offset="1" stop-color="${GRADIENT_END}"/>
    </linearGradient>
    <clipPath id="shape"><rect width="${CANVAS}" height="${CANVAS}" rx="${radius}"/></clipPath>
  </defs>
  <g clip-path="url(#shape)">
    <rect width="${CANVAS}" height="${CANVAS}" fill="url(#fill)"/>
    <path transform="${letters}" fill="${LETTERS}" d="${logoPath}"/>
  </g>
</svg>
`;
}

const workDir = mkdtempSync(join(tmpdir(), "vex-icons-"));
const icons = resolve("public/icons");
mkdirSync(icons, { recursive: true });

/** Rasterises `svg` to a `size` px square PNG at `out`. */
function writePng(svg: string, size: number, out: string) {
  const source = join(workDir, "icon.svg");
  writeFileSync(source, svg);
  try {
    execFileSync("sips", ["-s", "format", "png", "-z", String(size), String(size), source, "--out", out], {
      stdio: "pipe",
    });
  } catch (error) {
    // sips says what went wrong on stderr: keep it in the message.
    const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim();
    throw new Error(`sips could not write ${out}${stderr ? `: ${stderr}` : ""}`, { cause: error });
  }
}

try {
  const square = iconSvg();
  writePng(square, 192, join(icons, "icon-192.png"));
  writePng(square, 512, join(icons, "icon-512.png"));
  // iOS rounds the corners itself: the square stays square.
  writePng(square, 180, join(icons, "apple-touch-icon.png"));
  writePng(iconSvg({ maskable: true }), 512, join(icons, "maskable-512.png"));
  // Browser tabs show the icon as is: it gets its corners here.
  const rounded = iconSvg({ radius: CANVAS * 0.22 });
  writePng(rounded, 32, join(icons, "favicon-32.png"));
  writeFileSync(join(icons, "favicon.svg"), rounded);
  console.log("icons written to", icons);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
