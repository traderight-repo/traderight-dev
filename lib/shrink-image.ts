// shrink() is browser-only (createImageBitmap, canvas); the constants are shared with the server.

// shortcut: 4 MB keeps uploads under Vercel's 4.5 MB function body limit; switch to client-side Blob uploads if members hit it
export const MAX_LICENCE_BYTES = 4 * 1024 * 1024;
export const LICENCE_TOO_BIG = "That photo is over 4 MB. Try a smaller photo or a screenshot.";

// 2000px keeps licence text legible for admins while bringing phone photos well under the 4 MB server cap
export const MAX_EDGE = 2000;

/**
 * Re-encode in the browser: smaller upload and strips EXIF (incl. GPS). The server still validates everything.
 * Returns the original `file` unchanged when it can't be decoded, so `result !== file` means it was re-encoded.
 */
export async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file); // applies EXIF orientation; throws where the format can't be decoded
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // e.g. HEIC outside Safari: send the original, the server's size cap applies
  }
}
