import { fr } from "@/lib/typography";

import { AVATAR_SIZE, squareCrop } from "./profile";

// In the browser: turns the picked photo (up to 5 MB, maybe a HEIC from an
// iPhone) into the 256 px square that is uploaded, a few dozen KB.

export type ResizedAvatar = { ok: true; blob: Blob } | { ok: false; error: string };

// Enough for a 256 px face; the file stays small.
const WEBP_QUALITY = 0.86;

export async function resizeAvatar(file: File): Promise<ResizedAvatar> {
  const url = URL.createObjectURL(file);
  try {
    // An <img> decodes what the browser can show, HEIC included on Safari.
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch (cause) {
      console.error("resizeAvatar: cannot decode", file.type, cause);
      return {
        ok: false,
        error: fr("Ce navigateur ne sait pas lire cette photo. Choisis un JPEG ou un PNG."),
      };
    }

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = AVATAR_SIZE;
    const context = canvas.getContext("2d");
    if (context === null) {
      console.error("resizeAvatar: no 2D canvas context");
      return { ok: false, error: fr("La photo n'a pas pu être préparée. Réessaie.") };
    }
    const { x, y, side } = squareCrop(image.naturalWidth, image.naturalHeight);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

    // A browser that cannot encode WebP returns a PNG instead: at 256 px it
    // stays light, and the bucket accepts both.
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", WEBP_QUALITY),
    );
    if (blob === null) {
      console.error("resizeAvatar: toBlob gave nothing");
      return { ok: false, error: fr("La photo n'a pas pu être préparée. Réessaie.") };
    }
    return { ok: true, blob };
  } finally {
    URL.revokeObjectURL(url);
  }
}
