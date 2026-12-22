import { afterAll, expect, test } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, invite, licenceSubmission, offer, report, user } from "@/db/schema";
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
    phone: "0400000000", licenceNumber: `EW${String(run).slice(-7)}M`, licenceState: "WA", homeRegion: "WA",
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
      homeRegion: "WA", verificationStatus: "verified", createdAt,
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
    buyerId, category: "parts", description: "Pilot metrics", region: "WA", suburb: "Perth", lat: -31.95, lng: 115.86, createdAt: at(h),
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

test("pilot metrics: by-state breakdown, resend.dev inboxes and withdrawn invites excluded", async () => {
  const W = Date.UTC(2003, 0, 1) + (run % 300) * 24 * H;
  const from = new Date(W), to = new Date(W + 24 * H);
  // "now" member counts are global and shared, so compare before/after for NT (other test files seed WA)
  const nt = (m: Awaited<ReturnType<typeof pilotMetricsBetween>>) =>
    m.byState.find((r) => r.state === "NT") ?? { state: "NT", members: 0, verified: 0, pending: 0, requests: 0 };
  const before = await pilotMetricsBetween(from, to);
  expect(before.funnel.invited).toBe(0);

  const codes = [`MT${run}A`, `MT${run}B`, `MT${run}C`];
  const mk = async (key: string, email: string, status: string, inviteCode?: string) => {
    const id = `pilot-${run}-st-${key}`;
    pilotIds.push(id);
    await db.insert(user).values({
      id, name: `${key} State`, email, phone: "0400000000", licenceNumber: `ST${run}${key}`, licenceState: "NT",
      homeRegion: "NT", verificationStatus: status, createdAt: new Date(W + H), inviteCode,
    });
    return id;
  };
  await db.insert(invite).values([
    { code: codes[0], createdBy: "test", expiresAt: to, createdAt: new Date(W) }, // open, unused: invited
    { code: codes[1], createdBy: "test", expiresAt: to, createdAt: new Date(W), revokedAt: new Date(W + H) }, // withdrawn: not invited
    { code: codes[2], createdBy: "test", expiresAt: to, createdAt: new Date(W) }, // used: invited and registered
  ]);
  try {
    const v = await mk("v", `st-${run}-v@metrics.invalid`, "verified", codes[2]);
    await mk("p", `st-${run}-p@metrics.invalid`, "pending");
    await mk("r", `delivered+${run}@resend.dev`, "verified"); // Resend test inbox: never counted
    await db.insert(exchangeRequest).values({
      buyerId: v, category: "parts", description: "State metrics", region: "NT", suburb: "Darwin City", lat: -12.46, lng: 130.84, createdAt: new Date(W + 2 * H),
    });

    const after = await pilotMetricsBetween(from, to);
    expect(after.registrations).toBe(2);
    expect(after.funnel).toMatchObject({ invited: 2, registered: 1 });
    const [b, a] = [nt(before), nt(after)];
    expect([a.members - b.members, a.verified - b.verified, a.pending - b.pending, a.requests - b.requests]).toEqual([2, 1, 1, 1]);
  } finally {
    await db.delete(invite).where(inArray(invite.code, codes));
  }
}, 60_000);
