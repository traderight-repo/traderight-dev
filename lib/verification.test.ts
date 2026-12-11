import { afterAll, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { del, head } from "@vercel/blob";
import { db } from "@/db";
import { licenceSubmission, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { imageType } from "@/lib/storage";
import { submitLicence } from "@/lib/verification";
import { testInvite } from "@/lib/test-invite";

const run = Date.now();
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], "licence.jpg");
const keys: string[] = [];
let userId = "";

const rows = () => db.select().from(licenceSubmission).where(eq(licenceSubmission.userId, userId));

afterAll(async () => {
  if (keys.length) await del(keys).catch(() => {});
  if (userId) await db.delete(user).where(eq(user.id, userId));
});

test("sniffs JPEG, PNG and HEIC; rejects anything else", () => {
  const heic = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypheic")]);
  expect(imageType(new Uint8Array([0xff, 0xd8, 0xff]))?.ext).toBe("jpg");
  expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe("png");
  expect(imageType(heic)?.ext).toBe("heic");
  expect(imageType(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
});

test("upload is private and re-upload leaves exactly one object", async () => {
  const res = await auth.api.signUpEmail({
    body: { ...(await testInvite()),
      email: `test+${run}-lic@traderight.test`, password: "correct-horse-battery", name: "Test Sparky",
      phone: "0400000000", licenceNumber: `EW${String(run).slice(-7)}`, licenceState: "WA", homeRegion: "Peel",
    },
  });
  userId = res.user.id;

  expect(await submitLicence(userId, new File(["not an image"], "x.jpg"))).toMatch(/JPEG, PNG or HEIC/);
  expect(await submitLicence(userId, jpeg())).toBeNull();
  const [first] = await rows();
  keys.push(first.storageKey!);

  // private: no token → not readable
  expect((await fetch(first.storageKey!)).ok).toBe(false);

  expect(await submitLicence(userId, jpeg())).toBeNull();
  const after = await rows();
  keys.push(after[0].storageKey!);
  expect(after).toHaveLength(1);
  expect(after[0].storageKey).not.toBe(first.storageKey);
  await expect(head(first.storageKey!)).rejects.toThrow(); // old object deleted
  expect((await head(after[0].storageKey!)).size).toBeGreaterThan(0);
});

test("verified members cannot upload", async () => {
  await db.update(user).set({ verificationStatus: "verified" }).where(eq(user.id, userId));
  expect(await submitLicence(userId, jpeg())).toMatch(/can't submit/);
});
