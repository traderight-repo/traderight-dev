import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, licenceSubmission, user } from "@/db/schema";
import { purgeLicences } from "@/lib/verification";
import { sendStatusEmail } from "@/lib/email";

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
  adminId: string, targetUserId: string, action: AdminAction, reason = "", licenceExpiresAt = "",
): Promise<string | null> {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, adminId));
  if (caller?.role !== "admin") return "Only admins can do that.";
  if (!ADMIN_ACTIONS.includes(action)) return "Unknown action.";
  reason = reason.trim();
  if ((action === "decline" || action === "suspend") && !reason) return "Give a reason. The member will see it.";
  if (action === "approve") {
    const bad = expiryError(licenceExpiresAt);
    if (bad) return bad;
  }

  const [target] = await db.select({ id: user.id, email: user.email, name: user.name, status: user.verificationStatus }).from(user).where(eq(user.id, targetUserId));
  if (!target) return "Member not found.";
  if (!FROM[action].includes(target.status)) return `Can't ${action} a member who is ${target.status}.`;

  // shortcut: status is checked then written without a lock; fine for one pilot admin, add a WHERE on status if several admins review at once
  const now = new Date();
  const audit = db.insert(adminAuditLog).values({ adminId, targetUserId, action, reason: reason || null });
  const setStatus = (verificationStatus: string) => db.update(user).set({ verificationStatus }).where(eq(user.id, targetUserId));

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
    await db.batch([
      action === "approve"
        ? db.update(user).set({ verificationStatus: "verified", licenceExpiresAt, licenceExpiryWarnedAt: null }).where(eq(user.id, targetUserId))
        : setStatus("declined"),
      db.update(licenceSubmission).set({ outcome, reviewedAt: now }).where(eq(licenceSubmission.id, open.id)),
      audit,
    ]);
    // after the decision is committed; sendStatusEmail never throws, `now` keys idempotency per decision
    await sendStatusEmail(target, action === "approve" ? "approved" : "declined", reason, now);
    return null;
  }

  if (action === "suspend") {
    await db.batch([setStatus("suspended"), audit]);
    await sendStatusEmail(target, "suspended", reason, now);
    return null;
  }

  // restore: back to verified only if a licence was ever approved and hasn't since expired, so suspending never skips verification
  const [approved] = await db.select({ id: licenceSubmission.id }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, targetUserId), eq(licenceSubmission.outcome, "approved")));
  const [{ expiresAt }] = await db.select({ expiresAt: user.licenceExpiresAt }).from(user).where(eq(user.id, targetUserId));
  const lapsed = expiresAt != null && expiresAt < perthToday();
  await db.batch([setStatus(approved && !lapsed ? "verified" : "pending"), audit]);
  await sendStatusEmail(target, "restored", undefined, now);
  return null;
}

// deliberate for national use: WA is the latest zone, so a licence never lapses early in any state
/** Today's date in Perth as YYYY-MM-DD, the form licence expiry dates are stored in. */
export const perthToday = (at = new Date()) => at.toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });

/** Why `date` can't be a licence expiry date, or null. Expiry must be a real date after today (Perth). */
export function expiryError(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    return "Enter the licence expiry date shown on the photo.";
  }
  if (date <= perthToday()) return "That licence has expired. Decline it and ask for the current licence.";
  return null;
}

/** Admin records the expiry date for a verified member (backfill for members approved before expiry was kept). */
export async function setLicenceExpiry(adminId: string, targetUserId: string, date: string): Promise<string | null> {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, adminId));
  if (caller?.role !== "admin") return "Only admins can do that.";
  const bad = expiryError(date);
  if (bad) return bad;
  const [target] = await db.select({ status: user.verificationStatus }).from(user).where(eq(user.id, targetUserId));
  if (target?.status !== "verified") return "Only verified members have a licence expiry to set.";
  await db.batch([
    db.update(user).set({ licenceExpiresAt: date, licenceExpiryWarnedAt: null }).where(eq(user.id, targetUserId)),
    db.insert(adminAuditLog).values({ adminId, targetUserId, action: "set-expiry", reason: date }),
  ]);
  return null;
}

export const perthTime = (d: Date) =>
  d.toLocaleString("en-AU", { timeZone: "Australia/Perth", dateStyle: "medium", timeStyle: "short" });

/** The reason given with the member's most recent decline or suspension, shown to them. */
export async function latestReason(targetUserId: string, action: "decline" | "suspend" | "expire") {
  const [row] = await db.select({ reason: adminAuditLog.reason }).from(adminAuditLog)
    .where(and(eq(adminAuditLog.targetUserId, targetUserId), eq(adminAuditLog.action, action)))
    .orderBy(desc(adminAuditLog.createdAt)).limit(1);
  return row?.reason ?? null;
}
