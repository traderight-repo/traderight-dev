import { afterAll, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission, user } from "@/db/schema";
import { verificationMetrics } from "@/lib/metrics";

const run = Date.now();
const userId = `metrics-${run}`;
const H = 3_600_000;
// a one-hour window in 2001 unique to this run, so other tests' reviews never fall inside it
const from = new Date(Date.UTC(2001, 0, 1) + (run % 1_000_000) * H);
const to = new Date(from.getTime() + H);

afterAll(async () => {
  await db.delete(user).where(eq(user.id, userId)); // cascades to submissions
});

test("median time-to-verify, outcome counts, waiting and overdue", async () => {
  const before = await verificationMetrics(from, to);
  expect(before).toMatchObject({ medianHoursToVerify: null, approved: 0, declined: 0 });

  await db.insert(user).values({
    id: userId, name: "Metrics Test", email: `test+${run}-metrics@traderight.test`,
    phone: "0400000000", licenceNumber: `EW${String(run).slice(-7)}M`, licenceState: "WA", homeRegion: "Peel",
  });
  const reviewedAt = new Date(from.getTime() + 30 * 60_000);
  const reviewed = (hours: number, outcome: string) =>
    ({ userId, submittedAt: new Date(reviewedAt.getTime() - hours * H), reviewedAt, outcome });
  const now = Date.now();
  await db.insert(licenceSubmission).values([
    reviewed(1, "approved"), reviewed(2, "approved"), reviewed(10, "approved"),
    reviewed(5, "declined"),
    { userId, outcome: "approved", submittedAt: new Date(to.getTime()), reviewedAt: new Date(to.getTime() + H) }, // outside range
    { userId, submittedAt: new Date(now - 50 * H) }, // waiting, overdue
    { userId, submittedAt: new Date(now - 1 * H) }, // waiting, within SLA
  ]);

  const after = await verificationMetrics(from, to);
  expect(after.medianHoursToVerify).toBeCloseTo(2);
  expect(after).toMatchObject({ approved: 3, declined: 1 });
  // the queue is global and other test files add to it concurrently, but none seed overdue rows
  expect(after.overdue - before.overdue).toBe(1);
  expect(after.waiting).toBeGreaterThanOrEqual(after.overdue + 1);
});
