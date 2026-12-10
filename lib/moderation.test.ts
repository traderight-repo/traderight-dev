import { afterAll, beforeAll, expect, test } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, exchangeRequest, message, offer, report, user } from "@/db/schema";
import { getRequestForViewer, listFeed, makeOffer } from "@/lib/exchange";
import { listReports, openReportCount, reportContent, reportDetail, resolveReport } from "@/lib/moderation";

const run = Date.now();
const ids: Record<string, string> = {};
const REASON = "Looks like a scam listing";

async function member(key: string, role: string | null = null) {
  ids[key] = `mod-${run}-${key}`;
  await db.insert(user).values({
    id: ids[key], name: `${key} Sparky`, email: `test+${run}-mod-${key}@traderight.test`, phone: "0400000000",
    licenceNumber: `MD${run}${key}`, licenceState: "WA", homeRegion: "Perth Central", homeSuburb: "Perth",
    homeLat: -31.9523, homeLng: 115.8613, verificationStatus: "verified", role,
  });
}

const request = async (description: string) =>
  (await db.insert(exchangeRequest).values({
    buyerId: ids.buyer, category: "parts", description, region: "Perth Central", suburb: "Perth", lat: -31.9523, lng: 115.8613,
  }).returning({ id: exchangeRequest.id }))[0].id;

const reportId = async (key: string, targetId: string) =>
  (await db.select({ id: report.id }).from(report).where(and(eq(report.reporterId, ids[key]), eq(report.targetId, targetId))))[0]?.id;

beforeAll(async () => {
  for (const k of ["buyer", "seller", "stranger"]) await member(k);
  await member("admin", "admin");
}, 60_000);

afterAll(async () => {
  await db.delete(user).where(inArray(user.id, Object.values(ids))); // cascades to requests, offers, reports; the audit log stays
});

test("reports: who may report what, duplicates, the queue", async () => {
  const reqId = await request(`Moderation test ${run}`);
  const [{ id: offerId }] = await db.insert(offer).values({
    requestId: reqId, sellerId: ids.seller, priceCents: 4500, details: "Spare RCBO", pickupSuburb: "Perth", status: "accepted",
  }).returning({ id: offer.id });

  expect(await reportContent(ids.stranger, { targetType: "request", targetId: reqId, reason: "spam" })).toMatch(/5 to 500/);
  expect(await reportContent(ids.stranger, { targetType: "planet", targetId: reqId, reason: REASON })).toBeTruthy();
  expect(await reportContent(ids.stranger, { targetType: "request", targetId: reqId, reason: REASON })).toBeNull();
  expect(await reportContent(ids.stranger, { targetType: "request", targetId: reqId, reason: REASON })).toBe("You've already reported this.");
  expect(await reportContent(ids.buyer, { targetType: "request", targetId: reqId, reason: REASON })).toMatch(/own/);
  // exchanges and offers are reportable by their participants only
  expect(await reportContent(ids.stranger, { targetType: "exchange", targetId: offerId, reason: REASON })).toBe("That can't be reported.");
  expect(await reportContent(ids.stranger, { targetType: "offer", targetId: offerId, reason: REASON })).toBe("That can't be reported.");
  expect(await reportContent(ids.seller, { targetType: "exchange", targetId: offerId, reason: "Buyer never showed up" })).toBeNull();
  expect(await reportContent(ids.buyer, { targetType: "member", targetId: ids.seller, reason: "Rude in chat" })).toBeNull();

  const queue = (await listReports()).filter((r) => [reqId, offerId, ids.seller].includes(r.targetId));
  expect(queue).toMatchObject([
    { targetType: "request", preview: `Moderation test ${run}`, reporterFirstName: "stranger", reason: REASON, ageHours: 0, targetUserId: ids.buyer },
    { targetType: "exchange", preview: `Moderation test ${run}`, reporterFirstName: "seller", targetUserId: ids.buyer },
    { targetType: "member", preview: "seller Sparky", targetUserId: ids.seller },
  ]);
  expect(await openReportCount()).toBeGreaterThanOrEqual(3);

  // admin only
  const exchangeReport = await reportId("seller", offerId);
  expect(await reportDetail(ids.stranger, exchangeReport)).toBeNull();
  expect(await resolveReport(ids.stranger, exchangeReport, "dismiss", "fine")).toBe("Only admins can do that.");

  await db.insert(message).values({ offerId, senderId: ids.buyer, body: "See you at 5" });
  const detail = await reportDetail(ids.admin, exchangeReport);
  expect(detail?.target).toMatchObject({ kind: "exchange", exchange: { buyerId: ids.buyer, sellerId: ids.seller }, messages: [{ body: "See you at 5" }] });
  const views = await db.select().from(adminAuditLog).where(and(eq(adminAuditLog.adminId, ids.admin), eq(adminAuditLog.action, "view-exchange")));
  expect(views).toHaveLength(1);

  expect(await resolveReport(ids.admin, exchangeReport, "hide", "x")).toBe("Suspend the member from their page instead.");
  expect(await resolveReport(ids.admin, exchangeReport, "dismiss", "  ")).toBe("Add a note.");
  expect(await resolveReport(ids.admin, exchangeReport, "dismiss", "Sorted between them")).toBeNull();
  expect(await resolveReport(ids.admin, exchangeReport, "dismiss", "again")).toMatch(/already been resolved/);
  expect((await db.select().from(report).where(eq(report.id, exchangeReport)))[0]).toMatchObject({ status: "dismissed", resolvedBy: ids.admin });
  // a resolved report still shows the chat, so viewing it is still logged
  await reportDetail(ids.admin, exchangeReport);
  expect(await db.select().from(adminAuditLog).where(and(eq(adminAuditLog.adminId, ids.admin), eq(adminAuditLog.action, "view-exchange")))).toHaveLength(2);
}, 60_000);

test("hiding a request: gone from the feed and others' detail, its buyer sees a notice, audited", async () => {
  const reqId = await request(`Hide me ${run}`);
  expect(await reportContent(ids.stranger, { targetType: "request", targetId: reqId, reason: REASON })).toBeNull();
  expect(await reportContent(ids.seller, { targetType: "request", targetId: reqId, reason: "Also suspicious" })).toBeNull();
  const viewer = { id: ids.stranger, homeLat: -31.9523, homeLng: 115.8613 };
  expect((await listFeed(viewer)).map((r) => r.id)).toContain(reqId);

  expect(await resolveReport(ids.admin, await reportId("stranger", reqId), "hide", "Scam")).toBeNull();
  expect((await listFeed(viewer)).map((r) => r.id)).not.toContain(reqId);
  expect(await getRequestForViewer(ids.stranger, reqId)).toBeNull();
  expect(await getRequestForViewer(ids.buyer, reqId)).toMatchObject({ hidden: true });
  expect(await makeOffer(ids.seller, reqId, { price: "40", details: "Spare", pickupSuburb: "Perth" })).toBe("Request not found.");
  // every open report on the target is resolved together
  const statuses = (await db.select({ status: report.status }).from(report).where(eq(report.targetId, reqId))).map((r) => r.status);
  expect(statuses).toEqual(["actioned", "actioned"]);
  const audit = await db.select().from(adminAuditLog).where(and(eq(adminAuditLog.adminId, ids.admin), eq(adminAuditLog.action, "hide-request")));
  expect(audit).toMatchObject([{ targetUserId: ids.buyer, reason: "Scam" }]);
  expect(await reportContent(ids.buyer, { targetType: "request", targetId: reqId, reason: REASON })).toBe("That can't be reported."); // hidden
}, 60_000);
