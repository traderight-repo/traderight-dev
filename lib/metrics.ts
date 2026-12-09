import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission as s } from "@/db/schema";

export const SLA_HOURS = 48;

/**
 * Verification metrics for reviews made in [from, to): median hours from submission to approval and
 * approved/declined counts. `waiting` and `overdue` (waiting > 48h) are the queue as it stands now.
 */
export async function verificationMetrics(from: Date, to: Date) {
  const reviewed = and(gte(s.reviewedAt, from), lt(s.reviewedAt, to));
  const approved = and(eq(s.outcome, "approved"), reviewed);
  const [row] = await db
    .select({
      medianHoursToVerify: sql`percentile_cont(0.5) within group (order by extract(epoch from ${s.reviewedAt} - ${s.submittedAt}) / 3600) filter (where ${approved})`.mapWith(Number), // drizzle skips the mapper for null (no approvals)
      approved: sql`count(*) filter (where ${approved})`.mapWith(Number),
      declined: sql`count(*) filter (where ${and(eq(s.outcome, "declined"), reviewed)})`.mapWith(Number),
      waiting: sql`count(*) filter (where ${isNull(s.outcome)})`.mapWith(Number),
      overdue: sql`count(*) filter (where ${isNull(s.outcome)} and ${s.submittedAt} < now() - make_interval(hours => ${SLA_HOURS}))`.mapWith(Number),
    })
    .from(s);
  return row as { medianHoursToVerify: number | null; approved: number; declined: number; waiting: number; overdue: number };
}
