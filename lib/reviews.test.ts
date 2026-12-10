import { afterAll, beforeAll, expect, test } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, offer, review, user } from "@/db/schema";
import { memberReviews, memberStats, reviewStateFor, submitReview } from "@/lib/reviews";

const run = Date.now();
const ids: Record<string, string> = {};
const DAY = 86_400_000;

async function member(key: string) {
  ids[key] = `rv-${run}-${key}`;
  await db.insert(user).values({
    id: ids[key], name: `${key} Sparky`, email: `test+${run}-rv-${key}@traderight.test`, phone: "0400000000",
    licenceNumber: `RV${run}${key}`, licenceState: "WA", homeRegion: "Perth Central", homeSuburb: "Perth", verificationStatus: "verified",
  });
}

/** A finished exchange between buyer and seller, completed `daysAgo` days ago (or still accepted). */
async function exchange(buyer: string, seller: string, daysAgo = 0, status = "completed") {
  const completedAt = status === "completed" ? new Date(Date.now() - daysAgo * DAY) : null;
  const [r] = await db.insert(exchangeRequest).values({
    buyerId: ids[buyer], category: "parts", description: "Review test", region: "Perth Central", suburb: "Perth",
    lat: -31.95, lng: 115.86, status, completedAt,
  }).returning({ id: exchangeRequest.id });
  const [o] = await db.insert(offer).values({
    requestId: r.id, sellerId: ids[seller], priceCents: 4000, details: "Spare", pickupSuburb: "Perth", status, completedAt,
  }).returning({ id: offer.id });
  return o.id;
}

beforeAll(async () => {
  for (const k of ["buyer", "seller", "other", "stranger"]) await member(k);
}, 60_000);

afterAll(async () => {
  await db.delete(user).where(inArray(user.id, Object.values(ids))); // cascades to requests, offers, reviews
});

test("blind until both review; buyer and seller ratings stay separate", async () => {
  const o = await exchange("buyer", "seller");
  expect(await submitReview(ids.stranger, o, { stars: 5 })).toBe("Exchange not found.");
  expect(await submitReview(ids.buyer, o, { stars: "5", comment: "  Great, on time  " })).toBeNull();
  expect(await submitReview(ids.buyer, o, { stars: 4 })).toBe("You've already reviewed this exchange.");

  const buyerView = await reviewStateFor(ids.buyer, o);
  expect(buyerView).toMatchObject({ mine: { stars: 5, comment: "Great, on time" }, theirs: null, canReview: false });
  const sellerView = await reviewStateFor(ids.seller, o);
  expect(sellerView).toMatchObject({ mine: null, theirs: null, canReview: true });
  expect(sellerView!.revealsAt!.getTime()).toBeGreaterThan(Date.now() + 13 * DAY);
  expect(await reviewStateFor(ids.stranger, o)).toBeNull();
  expect((await memberStats(ids.seller))?.asSeller).toBeNull(); // hidden reviews never leak into averages
  expect(await memberReviews(ids.seller)).toEqual([]);

  expect(await submitReview(ids.seller, o, { stars: 4 })).toBeNull();
  expect((await reviewStateFor(ids.seller, o))?.theirs).toMatchObject({ stars: 5 });
  expect((await reviewStateFor(ids.buyer, o))?.theirs).toMatchObject({ stars: 4, comment: null });
  expect(await memberStats(ids.seller)).toMatchObject({
    firstName: "seller", suburb: "Perth", verified: true, completed: 1, asSeller: { average: 5, count: 1 }, asBuyer: null,
  });
  expect(await memberStats(ids.buyer)).toMatchObject({ completed: 1, asBuyer: { average: 4, count: 1 }, asSeller: null });
  const list = await memberReviews(ids.seller);
  expect(list).toMatchObject([{ stars: 5, comment: "Great, on time", role: "seller", reviewerFirstName: "buyer" }]);
  expect(JSON.stringify(await memberStats(ids.seller))).not.toMatch(/@traderight\.test|0400000000/);
}, 60_000);

test("averages to one decimal; a hidden review doesn't count", async () => {
  const [a, b] = [await exchange("other", "seller"), await exchange("other", "seller")];
  // mutually reviewed so visible
  for (const [o, s] of [[a, 4], [b, 4]] as const) {
    await submitReview(ids.other, o, { stars: s });
    await submitReview(ids.seller, o, { stars: 5 });
  }
  expect((await memberStats(ids.seller))?.asSeller).toEqual({ average: 4.3, count: 3 }); // 5, 4, 4
  await db.update(review).set({ hiddenAt: new Date() }).where(inArray(review.offerId, [a]));
  expect((await memberStats(ids.seller))?.asSeller).toEqual({ average: 4.5, count: 2 });
}, 60_000);

test("the 14-day window: submit refused after it, a single review revealed", async () => {
  const o = await exchange("stranger", "other", 15);
  expect(await submitReview(ids.stranger, o, { stars: 5 })).toBe("Reviews close 14 days after completion.");
  // reviewed by `other` before the window closed; the stranger never reviewed back
  await db.insert(review).values({ offerId: o, reviewerId: ids.other, revieweeId: ids.stranger, revieweeRole: "buyer", stars: 3 });
  expect(await reviewStateFor(ids.stranger, o)).toMatchObject({ theirs: { stars: 3 }, canReview: false });
  expect((await memberStats(ids.stranger))?.asBuyer).toEqual({ average: 3, count: 1 });
}, 60_000);

test("validation: stars, comment, not yet completed", async () => {
  const o = await exchange("stranger", "buyer");
  for (const stars of [0, 6, 2.5, "x", "2.5", null]) expect(await submitReview(ids.stranger, o, { stars })).toBe("Choose 1 to 5 stars.");
  expect(await submitReview(ids.stranger, o, { stars: 3, comment: "x".repeat(501) })).toMatch(/500/);
  const live = await exchange("stranger", "buyer", 0, "accepted");
  expect(await submitReview(ids.stranger, live, { stars: 3 })).toMatch(/confirmed/);
  expect(await submitReview(ids.stranger, o, { stars: 3, comment: "   " })).toBeNull();
  expect((await reviewStateFor(ids.stranger, o))?.mine).toMatchObject({ stars: 3, comment: null });
}, 60_000);
