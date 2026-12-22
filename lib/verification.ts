import { and, eq, inArray, isNotNull, isNull, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission, user } from "@/db/schema";
import { deleteLicence, imageType, putLicence } from "@/lib/storage";
import { LICENCE_TOO_BIG, MAX_LICENCE_BYTES } from "@/lib/shrink-image";

/** Upload (or replace) a member's licence photo. Returns an error message, or null on success. */
export async function submitLicence(userId: string, file: File): Promise<string | null> {
  const [member] = await db.select({ status: user.verificationStatus }).from(user).where(eq(user.id, userId));
  if (!member || !["pending", "declined"].includes(member.status)) return "Your account can't submit a licence right now.";
  if (!file.size) return "Choose a photo of your licence.";
  if (file.size > MAX_LICENCE_BYTES) return LICENCE_TOO_BIG;

  const bytes = await file.arrayBuffer();
  const type = imageType(new Uint8Array(bytes));
  if (!type) return "Upload a JPEG, PNG or HEIC photo.";

  // upload first, then repoint the row, then delete the old object: a failure never loses the current photo
  const storageKey = await putLicence(userId, bytes, type);
  const [open] = await db.select().from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, userId), isNull(licenceSubmission.outcome)));
  if (open) {
    await db.update(licenceSubmission).set({ storageKey, submittedAt: new Date() }).where(eq(licenceSubmission.id, open.id));
  } else {
    await db.insert(licenceSubmission).values({ userId, storageKey });
  }
  if (member.status === "declined") await db.update(user).set({ verificationStatus: "pending" }).where(eq(user.id, userId));
  if (open?.storageKey) await deleteLicence(open.storageKey);
  // declined photos are kept until the member re-uploads; this new photo replaces them
  await purgeLicences(userId, eq(licenceSubmission.outcome, "declined"));
  return null;
}

/** Deletes a member's stored photos (optionally only rows matching `where`) and marks those rows purged. */
export async function purgeLicences(userId: string, where?: SQL) {
  const owned = and(eq(licenceSubmission.userId, userId), isNotNull(licenceSubmission.storageKey), where);
  const rows = await db.select({ id: licenceSubmission.id, key: licenceSubmission.storageKey }).from(licenceSubmission).where(owned);
  if (!rows.length) return;
  // blob first: if it fails the row still points at the live object, so nothing is silently orphaned
  await deleteLicence(rows.map((r) => r.key!));
  await db.update(licenceSubmission).set({ storageKey: null, purgedAt: new Date() })
    .where(inArray(licenceSubmission.id, rows.map((r) => r.id)));
}
