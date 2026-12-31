import { and, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { feedback, user } from "@/db/schema";
import { requireActiveMember } from "@/lib/exchange";

// Pilot feedback about the app itself: members send it from any exchange page, the admin works through it.

export const FEEDBACK_MAX = 2000;
export const FEEDBACK_PER_DAY = 10;

/** A verified member sends feedback. Returns an error message, or null. */
export async function submitFeedback(userId: string, input: { message: unknown; path: unknown }): Promise<string | null> {
  const notActive = await requireActiveMember(userId);
  if (notActive) return notActive;
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (message.length < 5 || message.length > FEEDBACK_MAX) return `Tell us in 5 to ${FEEDBACK_MAX} characters.`;
  // the page they came from; only an app path, never a full URL someone typed in
  const path = typeof input.path === "string" && /^\/[\w\-/]{0,199}$/.test(input.path) ? input.path : "/exchange";
  const [{ n }] = await db.select({ n: sql`count(*)`.mapWith(Number) }).from(feedback)
    .where(and(eq(feedback.userId, userId), gt(feedback.createdAt, new Date(Date.now() - 86_400_000))));
  if (n >= FEEDBACK_PER_DAY) return "Thanks, you've sent a lot today. Please send more tomorrow.";
  await db.insert(feedback).values({ userId, path, message });
  return null;
}

export async function openFeedbackCount() {
  const [{ n }] = await db.select({ n: sql`count(*)`.mapWith(Number) }).from(feedback).where(isNull(feedback.doneAt));
  return n;
}

/** For /admin/feedback, newest first. Admin pages gate the caller. */
export function listFeedback(done: boolean) {
  return db.select({ id: feedback.id, path: feedback.path, message: feedback.message, createdAt: feedback.createdAt,
    doneAt: feedback.doneAt, adminNote: feedback.adminNote, memberId: user.id, memberName: user.name })
    .from(feedback).innerJoin(user, eq(user.id, feedback.userId))
    .where(done ? isNotNull(feedback.doneAt) : isNull(feedback.doneAt))
    .orderBy(desc(feedback.createdAt)).limit(200);
}

/** Admin marks feedback dealt with, with an optional note. Returns an error message, or null. */
export async function markFeedbackDone(adminId: string, id: string, note: string): Promise<string | null> {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, adminId));
  if (caller?.role !== "admin") return "Only admins can do that.";
  const updated = await db.update(feedback).set({ doneAt: new Date(), doneBy: adminId, adminNote: note.trim().slice(0, 500) || null })
    .where(and(eq(feedback.id, id), isNull(feedback.doneAt))).returning({ id: feedback.id });
  return updated.length ? null : "Already marked done.";
}
