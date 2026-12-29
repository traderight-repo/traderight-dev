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

/**
 * Copies a JPEG without its metadata segments (APP1 EXIF/XMP incl. GPS, APP3–APP15, comments); keeps APP0 (JFIF)
 * and APP2 (ICC colour). Null if it isn't a well-formed JPEG header.
 */
export function stripJpegMetadata(b: Uint8Array): Uint8Array | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; } // fill byte
    if (marker === 0xda) return concat([...keep, b.subarray(i)]); // start of scan: the rest is image data
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (end > b.length) return null;
    const isMetadata = (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2) || marker === 0xfe;
    if (!isMetadata) keep.push(b.subarray(i, end));
    i = end;
  }
  return null;
}

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * Stores a request photo; returns its blob URL, or null if it isn't a JPEG. Only JPEG is accepted because
 * the client re-encodes to JPEG; metadata is stripped here too, since a client could skip that re-encode.
 * Goes to the private store like licences; pages load it through /api/photos (lib/photos.ts), never by blob URL.
 */
export const putRequestPhoto = (requestId: string, bytes: ArrayBuffer) => putPrivateJpeg(`requests/${requestId}`, bytes);

/** A member's profile photo, same rules and store as request photos. */
export const putAvatar = (userId: string, bytes: ArrayBuffer) => putPrivateJpeg(`avatars/${userId}`, bytes);

async function putPrivateJpeg(folder: string, bytes: ArrayBuffer): Promise<string | null> {
  const clean = imageType(new Uint8Array(bytes))?.ext === "jpg" ? stripJpegMetadata(new Uint8Array(bytes)) : null;
  if (!clean) return null;
  const { url } = await put(`${folder}/${crypto.randomUUID()}.jpg`, Buffer.from(clean), { access: "private", contentType: "image/jpeg" });
  return url;
}

// rows written before photos went private still point at the public store (scripts/privatise-photos.mjs moves them)
export const deleteRequestPhoto = (url: string) =>
  del(url, new URL(url).hostname.includes(".public.") ? { token: process.env.PUBLIC_BLOB_READ_WRITE_TOKEN } : undefined);
export const deleteAvatar = deleteRequestPhoto;
