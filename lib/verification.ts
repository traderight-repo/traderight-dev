import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission, user } from "@/db/schema";
import { deleteLicence, imageType, putLicence } from "@/lib/storage";

// shortcut: 4 MB keeps uploads under Vercel's 4.5 MB function body limit; switch to client-side Blob uploads if members hit it
export const MAX_LICENCE_BYTES = 4 * 1024 * 1024;

/** Upload (or replace) a member's licence photo. Returns an error message, or null on success. */
export async function submitLicence(userId: string, file: File): Promise<string | null> {
  const [member] = await db.select({ status: user.verificationStatus }).from(user).where(eq(user.id, userId));
  if (!member || !["pending", "declined"].includes(member.status)) return "Your account can't submit a licence right now.";
  if (!file.size) return "Choose a photo of your licence.";
  if (file.size > MAX_LICENCE_BYTES) return "That photo is over 4 MB. Try a smaller photo or a screenshot.";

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
  return null;
}
