import { del, put } from "@vercel/blob";

const HEIF_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "heif"];

// Sniff the real type from magic bytes; the browser-supplied MIME type is untrusted (and often empty for HEIC).
export function imageType(b: Uint8Array): { ext: string; contentType: string } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", contentType: "image/jpeg" };
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return { ext: "png", contentType: "image/png" };
  if (ascii(4, 8) === "ftyp" && HEIF_BRANDS.includes(ascii(8, 12))) return { ext: "heic", contentType: "image/heic" };
  return null;
}

/** Stores a licence photo privately; returns the blob URL used as storageKey. */
export async function putLicence(userId: string, bytes: ArrayBuffer, type: { ext: string; contentType: string }) {
  const { url } = await put(`licences/${userId}/${crypto.randomUUID()}.${type.ext}`, bytes, {
    access: "private",
    contentType: type.contentType,
  });
  return url;
}

export const deleteLicence = (storageKey: string | string[]) => del(storageKey);
