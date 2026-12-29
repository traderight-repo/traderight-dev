import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, offer, review, user } from "@/db/schema";
import { avatarSrc } from "@/lib/photos";
import { isUniqueViolation, requireVerified } from "@/lib/exchange";

// Blind reviews: each side's review stays hidden until the other has reviewed too, or the window closes.

export const REVIEW_WINDOW_DAYS = 14;
const WINDOW_MS = REVIEW_WINDOW_DAYS * 86_400_000;

/**
 * The one visibility rule for reviews; every read of other people's reviews (lists, averages) must use it.
 * Columns spelled out: drizzle drops table names in single-table selects, which would bind the subqueries wrongly.
 */
export const reviewVisible = sql`("review"."hidden_at" is null and (
  exists (select 1 from "review" r2 where r2.offer_id = "review"."offer_id" and r2.reviewer_id <> "review"."reviewer_id")
  or (now() at time zone 'utc') > (select o.completed_at from "offer" o where o.id = "review"."offer_id") + make_interval(days => ${REVIEW_WINDOW_DAYS})
))`;

async function exchangeFor(userId: string, offerId: string) {
  const [o] = await db.select({
    status: offer.status, completedAt: offer.completedAt, sellerId: offer.sellerId, buyerId: exchangeRequest.buyerId,
  }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, offerId));
  return o && (o.buyerId === userId || o.sellerId === userId) ? o : null;
}

const parseStars = (v: unknown) => {
  const n = typeof v === "string" && /^\s*\d\s*$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
};

/** One review per member per completed exchange, within 14 days of completion. Returns an error message, or null. */
export async function submitReview(userId: string, offerId: string, input: { stars: unknown; comment?: unknown }): Promise<string | null> {
  const notVerified = await requireVerified(userId);
  if (notVerified) return notVerified;
  const o = await exchangeFor(userId, offerId);
  if (!o) return "Exchange not found.";
  if (o.status !== "completed" || !o.completedAt) return "You can review once you've both confirmed the exchange.";
  if (Date.now() > o.completedAt.getTime() + WINDOW_MS) return "Reviews close 14 days after completion.";
  const stars = parseStars(input.stars);
  if (stars == null) return "Choose 1 to 5 stars.";
  const comment = typeof input.comment === "string" ? input.comment.trim() : "";
  if (comment.length > 500) return "Keep your comment to 500 characters.";

  const isBuyer = o.buyerId === userId;
  try {
    await db.insert(review).values({
      offerId, reviewerId: userId, revieweeId: isBuyer ? o.sellerId : o.buyerId,
      revieweeRole: isBuyer ? "seller" : "buyer", stars, comment: comment || null,
    });
  } catch (e) {
    if (isUniqueViolation(e)) return "You've already reviewed this exchange.";
    throw e;
  }
  return null;
}

const reviewFields = { id: review.id, stars: review.stars, comment: review.comment, createdAt: review.createdAt };

/**
 * The viewer's review of an exchange (always shown to them) and the other's (only once visible).
 * `revealsAt`: when the window closes. Null if the viewer isn't part of the exchange.
 */
export async function reviewStateFor(userId: string, offerId: string) {
  const o = await exchangeFor(userId, offerId);
  if (!o) return null;
  const [[mine], [theirs]] = await Promise.all([
    db.select(reviewFields).from(review).where(and(eq(review.offerId, offerId), eq(review.reviewerId, userId))),
    db.select(reviewFields).from(review).where(and(eq(review.offerId, offerId), ne(review.reviewerId, userId), reviewVisible)),
  ]);
  const revealsAt = o.completedAt ? new Date(o.completedAt.getTime() + WINDOW_MS) : null;
  return {
    mine: mine ?? null,
    theirs: theirs ?? null,
    canReview: o.status === "completed" && !mine && revealsAt != null && Date.now() <= revealsAt.getTime(),
    revealsAt,
  };
}

type Rating = { average: number; count: number } | null;

/**
 * Public profile numbers: completed exchanges (as buyer or seller) and separate buyer/seller ratings from
 * visible reviews only. Never contact details. Null if the member doesn't exist.
 */
export async function memberStats(memberId: string) {
  const [m] = await db.select({
    id: user.id, firstName: sql<string>`split_part(${user.name}, ' ', 1)`, suburb: user.homeSuburb, image: user.image,
    verified: sql<boolean>`${user.verificationStatus} = 'verified'`, memberSince: user.createdAt,
  }).from(user).where(eq(user.id, memberId));
  if (!m) return null;
  const [[{ completed }], ratings] = await Promise.all([
    db.select({ completed: sql`count(*)`.mapWith(Number) }).from(offer)
      .innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
      .where(and(eq(offer.status, "completed"), or(eq(offer.sellerId, memberId), eq(exchangeRequest.buyerId, memberId)))),
    db.select({
      role: review.revieweeRole,
      average: sql`round(avg(${review.stars}), 1)`.mapWith(Number),
      count: sql`count(*)`.mapWith(Number),
    }).from(review).where(and(eq(review.revieweeId, memberId), reviewVisible)).groupBy(review.revieweeRole),
  ]);
  const rating = (role: string): Rating => {
    const r = ratings.find((x) => x.role === role);
    return r ? { average: r.average, count: r.count } : null;
  };
  return { ...m, image: avatarSrc(m.id, m.image), completed, asSeller: rating("seller"), asBuyer: rating("buyer") };
}

/** Visible reviews of a member, newest first. `role` is the role the member was rated in. */
export function memberReviews(memberId: string, limit = 10) {
  return db.select({
    id: review.id, stars: review.stars, comment: review.comment, role: review.revieweeRole, createdAt: review.createdAt,
    reviewerId: user.id, reviewerFirstName: sql<string>`split_part(${user.name}, ' ', 1)`, reviewerImage: user.image,
  }).from(review).innerJoin(user, eq(review.reviewerId, user.id))
    .where(and(eq(review.revieweeId, memberId), reviewVisible))
    .orderBy(desc(review.createdAt)).limit(limit)
    .then((rows) => rows.map(({ reviewerId, ...r }) => ({ ...r, reviewerImage: avatarSrc(reviewerId, r.reviewerImage) })));
}
