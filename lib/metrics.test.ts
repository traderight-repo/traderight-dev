import { afterAll, expect, test } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, licenceSubmission, offer, report, user } from "@/db/schema";
import { pilotMetrics, pilotMetricsBetween, verificationMetrics } from "@/lib/metrics";

const run = Date.now();
const userId = `metrics-${run}`;
const H = 3_600_000;
// a one-hour window in 2001 unique to this run, so other tests' reviews never fall inside it
const from = new Date(Date.UTC(2001, 0, 1) + (run % 1_000_000) * H);
const to = new Date(from.getTime() + H);

const pilotIds: string[] = [];

afterAll(async () => {
  await db.delete(user).where(eq(user.id, userId)); // cascades to submissions
  if (pilotIds.length) await db.delete(user).where(inArray(user.id, pilotIds)); // cascades to everything seeded below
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

test("pilot metrics: every figure over a seeded window, test users excluded", async () => {
  // a one-day window in 2002 unique to this run; figures counted "now" are compared before/after
  const W = Date.UTC(2002, 0, 1) + (run % 300) * 24 * H;
  const from = new Date(W), to = new Date(W + 24 * H);
  const at = (h: number) => new Date(W + h * H);
  const before = await pilotMetricsBetween(from, to);
  expect(before).toMatchObject({ requestsPosted: 0, pctWithOffer: null, medianHoursToFirstOffer: null, accepted: 0, pctCompleted: null, registrations: 0 });

  // real members use a non-test domain so they count; `t` is a test sign-up and must not
  const mk = async (key: string, createdAt: Date, email = `pilot-${run}-${key}@metrics.invalid`) => {
    const id = `pilot-${run}-${key}`;
    pilotIds.push(id);
    await db.insert(user).values({
      id, name: `${key} Pilot`, email, phone: "0400000000", licenceNumber: `PM${run}${key}`, licenceState: "WA",
      homeRegion: "Perth Central", verificationStatus: "verified", createdAt,
    });
    return id;
  };
  const b = await mk("b", at(1)), s1 = await mk("s1", at(2)), s2 = await mk("s2", at(3));
  await mk("out", at(-1)); // registered before the window
  const t = await mk("t", at(1), `test+${run}-pilot@traderight.test`);
  const approved = (userId: string, createdH: number, hours: number) =>
    ({ userId, outcome: "approved", submittedAt: at(createdH), reviewedAt: at(createdH + hours) });
  await db.insert(licenceSubmission).values([approved(b, 1, 1), approved(s1, 2, 10), approved(s2, 3, 50), approved(t, 1, 100)]);

  const req = async (buyerId: string, h: number) => (await db.insert(exchangeRequest).values({
    buyerId, category: "parts", description: "Pilot metrics", region: "Perth Central", suburb: "Perth", lat: -31.95, lng: 115.86, createdAt: at(h),
  }).returning({ id: exchangeRequest.id }))[0].id;
  const off = (requestId: string, sellerId: string, h: number, status: string) =>
    db.insert(offer).values({ requestId, sellerId, priceCents: 1000, details: "x", pickupSuburb: "Perth", status, createdAt: at(h) });
  const r1 = await req(b, 4), r2 = await req(b, 5), r4 = await req(b, 7), r5 = await req(b, 8);
  await req(b, 6); // no offers
  await off(r1, s1, 6, "completed"); await off(r1, s2, 8, "closed"); // first offer after 2h
  await off(r2, s1, 9, "cancelled"); await off(r2, s2, 10, "completed"); // 4h
  await off(r4, s2, 13, "accepted"); // 6h
  await off(r5, t, 9, "completed"); // test seller: not an offer, not an exchange
  await off(await req(t, 5), s1, 6, "completed"); // test buyer: excluded entirely
  await off(await req(b, -2), s1, 1, "completed"); // posted before the window
  await db.insert(report).values([
    { reporterId: b, targetType: "member", targetId: s1, targetUserId: s1, reason: "Pilot open report" },
    { reporterId: b, targetType: "member", targetId: s2, targetUserId: s2, reason: "Pilot dismissed", status: "dismissed" },
    { reporterId: t, targetType: "member", targetId: s1, targetUserId: s1, reason: "Test reporter" },
  ]);

  const after = await pilotMetricsBetween(from, to);
  expect(after).toMatchObject({
    requestsPosted: 5, pctWithOffer: 60, medianHoursToFirstOffer: 4,
    accepted: 4, completed: 2, cancelled: 1, pctCompleted: 50,
    registrations: 3, medianHoursToVerify: 10, verifiedOver48h: 1, repeatMembers: 1,
  });
  expect(after.p90HoursToVerify).toBeCloseTo(42); // 10 + 0.8 × (50 − 10)
  // shared database: other test files only add @traderight.test users, which are excluded
  expect(after.verifiedMembers - before.verifiedMembers).toBe(4);
  expect(after.openReports - before.openReports).toBe(1);

  expect(await pilotMetrics(b, "all")).toBeNull(); // not an admin
  await db.update(user).set({ role: "admin" }).where(eq(user.id, t));
  expect(await pilotMetrics(t, "7d")).toMatchObject({ requestsPosted: expect.any(Number) });
}, 60_000);
