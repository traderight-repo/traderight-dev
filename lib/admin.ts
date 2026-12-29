import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, licenceSubmission, user } from "@/db/schema";
import { purgeLicences } from "@/lib/verification";
import { sendStatusEmail } from "@/lib/email";
import { notify } from "@/lib/notifications";

const RACED = "This member was just reviewed by someone else. Reload to see the current status.";

/**
 * Updates the member only while their status is still one of `from`, and writes the audit row in the same statement
 * from the updated row: a concurrent review that commits first leaves this one changing and logging nothing.
 */
function guardedUpdate(
  adminId: string, targetUserId: string, action: string, reason: string | null, from: string[], set: Partial<typeof user.$inferInsert>,
) {
  const updated = db.$with("updated").as(
    db.update(user).set(set).where(and(eq(user.id, targetUserId), inArray(user.verificationStatus, from))).returning({ id: user.id }),
  );
  return db.with(updated).insert(adminAuditLog)
    .select(sql`select gen_random_uuid()::text, ${adminId}, ${updated.id}, ${action}, ${reason}, now() from ${updated}`)
    .returning({ id: adminAuditLog.id });
}

export const ADMIN_ACTIONS = ["approve", "decline", "suspend", "restore"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

// which statuses each action may start from
const FROM: Record<AdminAction, string[]> = {
  approve: ["pending"],
  decline: ["pending"],
  suspend: ["pending", "verified", "declined"],
  restore: ["suspended"],
};

/**
 * Applies one admin decision to a member and writes its audit row. Returns an error message, or null on success.
 * Re-checks the caller is an admin itself, so every entry point is safe.
 */
export async function reviewMember(
  adminId: string, targetUserId: string, action: AdminAction, reason = "", licenceExpiresAt = "", seenStatus?: string,
): Promise<string | null> {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, adminId));
  if (caller?.role !== "admin") return "Only admins can do that.";
  if (!ADMIN_ACTIONS.includes(action)) return "Unknown action.";
  reason = sentence(reason);
  if ((action === "decline" || action === "suspend") && !reason) return "Give a reason. The member will see it.";
  if (action === "approve") {
    const bad = expiryError(licenceExpiresAt);
    if (bad) return bad;
  }

  const [target] = await db.select({ id: user.id, email: user.email, name: user.name, status: user.verificationStatus }).from(user).where(eq(user.id, targetUserId));
  if (!target) return "Member not found.";
  // the status changed since the admin's page loaded: another admin got there first
  if (seenStatus && seenStatus !== target.status) return RACED;
  if (!FROM[action].includes(target.status)) return `Can't ${action} a member who is ${target.status}.`;

  const now = new Date();
  const setStatus = (set: Partial<typeof user.$inferInsert>) => guardedUpdate(adminId, targetUserId, action, reason || null, FROM[action], set);

  if (action === "approve" || action === "decline") {
    const [open] = await db.select({ id: licenceSubmission.id }).from(licenceSubmission)
      .where(and(eq(licenceSubmission.userId, targetUserId), isNull(licenceSubmission.outcome)));
    if (!open) return "This member has no licence photo awaiting review.";
    if (action === "approve") {
      // purge before approving: if the delete fails the member stays pending, never verified with a photo still stored
      try {
        await purgeLicences(targetUserId);
      } catch (e) {
        console.error(e);
        return "Couldn't delete the licence photo, so the member was not approved. Try again.";
      }
    }
    const outcome = action === "approve" ? "approved" : "declined";
    const [applied] = await db.batch([
      setStatus(action === "approve" ? { verificationStatus: "verified", licenceExpiresAt, licenceExpiryWarnedAt: null } : { verificationStatus: "declined" }),
      db.update(licenceSubmission).set({ outcome, reviewedAt: now }).where(and(eq(licenceSubmission.id, open.id), isNull(licenceSubmission.outcome))),
    ]);
    if (!applied.length) return RACED;
    // after the decision is committed; sendStatusEmail never throws, `now` keys idempotency per decision
    await sendStatusEmail(target, action === "approve" ? "approved" : "declined", reason, now);
    // only approved members can open the bell; a declined member sees the outcome on /licence
    if (action === "approve") await notify(target, "licence-approved", { title: "You're verified. You can now post requests and make offers.", href: "/exchange", email: false });
    return null;
  }

  if (action === "suspend") {
    // close any open submission with the suspension so a later restore asks for a fresh photo instead of an empty review
    const [applied] = await db.batch([
      setStatus({ verificationStatus: "suspended" }),
      db.update(licenceSubmission).set({ outcome: "suspended", reviewedAt: now })
        .where(and(eq(licenceSubmission.userId, targetUserId), isNull(licenceSubmission.outcome))),
    ]);
    if (!applied.length) return RACED;
    // after commit: a suspension can last indefinitely, so keep no licence photo; a failed delete is logged, never thrown
    await purgeLicences(targetUserId).catch((e) => console.error("licence purge on suspend failed", targetUserId, e));
    await sendStatusEmail(target, "suspended", reason, now);
    return null;
  }

  // restore: back to verified only if a licence was ever approved and hasn't since expired, so suspending never skips verification
  const [approved] = await db.select({ id: licenceSubmission.id }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, targetUserId), eq(licenceSubmission.outcome, "approved")));
  const [{ expiresAt }] = await db.select({ expiresAt: user.licenceExpiresAt }).from(user).where(eq(user.id, targetUserId));
  const lapsed = expiresAt != null && expiresAt < perthToday();
  if (!(await setStatus({ verificationStatus: approved && !lapsed ? "verified" : "pending" })).length) return RACED;
  await sendStatusEmail(target, "restored", undefined, now);
  return null;
}

// deliberate for national use: WA is the latest zone, so a licence never lapses early in any state
/** Today's date in Perth as YYYY-MM-DD, the form licence expiry dates are stored in. */
export const perthToday = (at = new Date()) => at.toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });

export const MAX_EXPIRY_YEARS = 10;

/**
 * Why `date` can't be a licence expiry date, or null. Expiry must be a real date from today (Perth; a licence is
 * valid on its expiry day) to 10 years ahead. `verified` picks the wording for a member who is already verified.
 */
export function expiryError(date: string, verified = false, today = perthToday()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    return "Enter the licence expiry date shown on the photo.";
  }
  if (date < today) {
    return verified
      ? "That date has passed. Enter the current licence's expiry date, or suspend the member until they provide one."
      : "That licence has expired. Decline it and ask for the current licence.";
  }
  if (date > `${Number(today.slice(0, 4)) + MAX_EXPIRY_YEARS}${today.slice(4)}`) return `Check the date: licences don't run more than ${MAX_EXPIRY_YEARS} years.`;
  return null;
}

/** Trimmed, ending in . ! or ? so it reads as a sentence wherever it is shown to the member. */
export const sentence = (text: string) => {
  const t = text.trim();
  return !t || /[.!?]$/.test(t) ? t : `${t}.`;
};

/** Admin records the expiry date for a verified member (backfill for members approved before expiry was kept). */
export async function setLicenceExpiry(adminId: string, targetUserId: string, date: string): Promise<string | null> {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, adminId));
  if (caller?.role !== "admin") return "Only admins can do that.";
  const bad = expiryError(date, true);
  if (bad) return bad;
  const [target] = await db.select({ status: user.verificationStatus }).from(user).where(eq(user.id, targetUserId));
  if (target?.status !== "verified") return "Only verified members have a licence expiry to set.";
  const applied = await guardedUpdate(adminId, targetUserId, "set-expiry", date, ["verified"], { licenceExpiresAt: date, licenceExpiryWarnedAt: null });
  return applied.length ? null : RACED;
}

export const perthTime = (d: Date) =>
  d.toLocaleString("en-AU", { timeZone: "Australia/Perth", dateStyle: "medium", timeStyle: "short" });

/** The reason given with the member's most recent decline or suspension, shown to them. */
export async function latestReason(targetUserId: string, action: "decline" | "suspend" | "expire") {
  const [row] = await db.select({ reason: adminAuditLog.reason }).from(adminAuditLog)
    .where(and(eq(adminAuditLog.targetUserId, targetUserId), eq(adminAuditLog.action, action)))
    .orderBy(desc(adminAuditLog.createdAt)).limit(1);
  // decline/suspend reasons stored before they were punctuated; the expire note is followed by the page's own "."
  return row?.reason == null ? null : action === "expire" ? row.reason : sentence(row.reason);
}
