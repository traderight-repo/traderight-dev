import { expect, test, vi } from "vitest";
import { put } from "@vercel/blob";
import { putRequestPhoto, stripJpegMetadata } from "@/lib/storage";

vi.mock("@vercel/blob", () => ({ put: vi.fn(async () => ({ url: "https://x.private.blob.vercel-storage.com/a.jpg" })), del: vi.fn() }));

const seg = (marker: number, payload: string) => {
  const p = new TextEncoder().encode(payload);
  return [0xff, marker, (p.length + 2) >> 8, (p.length + 2) & 0xff, ...p];
};
const jpeg = new Uint8Array([
  0xff, 0xd8,
  ...seg(0xe0, "JFIF\0"),
  ...seg(0xe1, "Exif\0\0GPS-LAT-31.95"),
  ...seg(0xe2, "ICC_PROFILE\0"),
  ...seg(0xfe, "comment"),
  ...seg(0xdb, "quant"),
  0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9,
]);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

test("stripJpegMetadata drops EXIF and comments, keeps JFIF, ICC, tables and scan data", () => {
  const out = stripJpegMetadata(jpeg)!;
  expect(text(out)).not.toContain("GPS");
  expect(text(out)).not.toContain("comment");
  for (const s of ["JFIF", "ICC_PROFILE", "quant"]) expect(text(out)).toContain(s);
  expect([...out.slice(-5)]).toEqual([1, 2, 3, 0xff, 0xd9]);
});

test("stripJpegMetadata rejects malformed input", () => {
  expect(stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0x00, 0x00, 0, 0]))).toBeNull();
  expect(stripJpegMetadata(jpeg.slice(0, 20))).toBeNull(); // truncated before the scan
});

test("putRequestPhoto uploads the stripped JPEG and refuses anything else", async () => {
  expect(await putRequestPhoto("r1", jpeg.slice().buffer)).toMatch(/^https:/);
  const uploaded = vi.mocked(put).mock.calls[0][1] as Buffer;
  expect(uploaded.toString()).not.toContain("GPS");
  expect(vi.mocked(put).mock.calls[0][2]).toMatchObject({ access: "private" });
  expect(await putRequestPhoto("r1", new TextEncoder().encode("\x89PNG\r\n\x1a\n").buffer as ArrayBuffer)).toBeNull();
});
