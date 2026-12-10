import { and, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { exchangeRequest, message, offer, user } from "@/db/schema";
import { sendExchangeEmail } from "@/lib/email";
import { notifyThread } from "@/lib/realtime";
import { findSuburb } from "@/lib/suburbs";

// Exchange business rules. Writes return an error message (or null); reads never expose another member's
// email or phone, only their first name and suburb.

export const CATEGORIES = ["parts", "tools", "equipment", "hire"] as const;
export type Category = (typeof CATEGORIES)[number];

export const DEFAULT_RADIUS_KM = 15;
const NOT_VERIFIED = "Only verified members can do that.";
const ALREADY_ACCEPTED = "This request already has an accepted offer.";

const firstName = (name: unknown) => sql<string>`split_part(${name}, ' ', 1)`;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** "45", "$45.50", "1,000" → cents; null unless $1–$1,000,000 with at most 2 decimals. */
export function parsePrice(input: unknown): number | null {
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(str(input).replace(/^\$/, "").replace(/,/g, ""));
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents >= 100 && cents <= 100_000_000 ? cents : null;
}

export const formatPrice = (cents: number) =>
  "$" + (cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

// re-read from the DB on every write: a session keeps its old status after an admin suspends the member
async function verifiedMember(userId: string) {
  const [m] = await db.select({
    id: user.id, name: user.name, email: user.email, status: user.verificationStatus,
    homeRegion: user.homeRegion, homeSuburb: user.homeSuburb, homeLat: user.homeLat, homeLng: user.homeLng,
  }).from(user).where(eq(user.id, userId));
  return m?.status === "verified" ? m : null;
}

export async function requireVerified(userId: string): Promise<string | null> {
  return (await verifiedMember(userId)) ? null : NOT_VERIFIED;
}

/** For members who registered before suburbs existed. Returns an error message, or null. */
export async function setHomeSuburb(userId: string, suburbName: string): Promise<string | null> {
  const s = findSuburb(suburbName);
  if (!s) return "Choose your suburb from the list.";
  await db.update(user).set({ homeSuburb: s.name, homeLat: s.lat, homeLng: s.lng }).where(eq(user.id, userId));
  return null;
}

// only URLs our own putRequestPhoto produced, so a forged form can't embed arbitrary images
const PHOTO_URL = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/requests\/[\w-]+\/[\w-]+\.jpg$/i;

/**
 * Posts a request at the buyer's home suburb. Pass `id` when a photo was already uploaded under it
 * (putRequestPhoto(id, bytes) → photoUrl).
 */
export async function createRequest(
  userId: string,
  input: { category: unknown; description: unknown; partNumber?: unknown; photoUrl?: string | null; id?: string },
): Promise<{ id: string } | { error: string }> {
  const buyer = await verifiedMember(userId);
  if (!buyer) return { error: NOT_VERIFIED };
  if (!buyer.homeSuburb || buyer.homeLat == null || buyer.homeLng == null) return { error: "Set your suburb first." };
  const category = str(input.category);
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: "Choose a category." };
  const description = str(input.description);
  if (description.length < 5 || description.length > 1000) return { error: "Describe what you need in 5 to 1000 characters." };
  const partNumber = str(input.partNumber);
  if (partNumber.length > 60) return { error: "Part number is too long (60 characters max)." };
  if (input.photoUrl && !PHOTO_URL.test(input.photoUrl)) return { error: "That photo couldn't be used. Try again." };

  const [row] = await db.insert(exchangeRequest).values({
    ...(input.id && { id: input.id }),
    buyerId: userId, category, description, partNumber: partNumber || null, photoUrl: input.photoUrl || null,
    region: buyer.homeRegion, suburb: buyer.homeSuburb, lat: buyer.homeLat, lng: buyer.homeLng,
  }).returning({ id: exchangeRequest.id });
  return { id: row.id };
}

const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
};

export async function makeOffer(
  sellerId: string,
  requestId: string,
  input: { price: unknown; details: unknown; pickupSuburb: unknown },
): Promise<string | null> {
  if (!(await verifiedMember(sellerId))) return NOT_VERIFIED;
  const [req] = await db.select({ buyerId: exchangeRequest.buyerId, status: exchangeRequest.status, description: exchangeRequest.description })
    .from(exchangeRequest).where(eq(exchangeRequest.id, requestId));
  if (!req) return "Request not found.";
  if (req.buyerId === sellerId) return "You can't make an offer on your own request.";
  if (req.status !== "open") return "This request is no longer taking offers.";
  const priceCents = parsePrice(input.price);
  if (priceCents == null) return "Enter a price from $1 to $1,000,000, e.g. 45 or 45.50.";
  const details = str(input.details);
  if (details.length < 2 || details.length > 500) return "Describe the item in 2 to 500 characters.";
  const pickupSuburb = findSuburb(input.pickupSuburb)?.name ?? str(input.pickupSuburb);
  if (pickupSuburb.length < 2 || pickupSuburb.length > 60) return "Enter the pickup suburb.";

  let offerId: string;
  try {
    [{ id: offerId }] = await db.insert(offer).values({ requestId, sellerId, priceCents, details, pickupSuburb }).returning({ id: offer.id });
  } catch (e) {
    if (isUniqueViolation(e)) return "You've already made an offer on this request.";
    throw e;
  }
  const [buyer] = await db.select({ id: user.id, email: user.email, name: user.name }).from(user).where(eq(user.id, req.buyerId));
  // after commit; never throws
  if (buyer) await sendExchangeEmail("offer-received", buyer, { PRICE: formatPrice(priceCents), REQUEST: req.description }, `offer-received/${offerId}`);
  return null;
}

/** Accepts one offer and closes the rest, atomically. The partial unique index offer_one_accepted is the race guard. */
export async function acceptOffer(buyerId: string, offerId: string): Promise<string | null> {
  const buyer = await verifiedMember(buyerId);
  if (!buyer) return NOT_VERIFIED;
  const [o] = await db.select({
    requestId: offer.requestId, status: offer.status, buyerId: exchangeRequest.buyerId,
    requestStatus: exchangeRequest.status, description: exchangeRequest.description,
  }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, offerId));
  if (!o || o.buyerId !== buyerId) return "Offer not found.";
  if (o.requestStatus !== "open") return ALREADY_ACCEPTED;
  if (o.status !== "pending") return "This offer is no longer open.";

  const now = new Date();
  let accepted: { sellerId: string }[], closed: { id: string; sellerId: string }[];
  try {
    // status guards in every WHERE: a concurrent accept that commits first leaves this batch changing nothing
    [accepted, closed] = await db.batch([
      db.update(offer).set({ status: "accepted", decidedAt: now })
        .where(and(eq(offer.id, offerId), eq(offer.status, "pending"))).returning({ sellerId: offer.sellerId }),
      db.update(offer).set({ status: "closed", decidedAt: now })
        .where(and(eq(offer.requestId, o.requestId), ne(offer.id, offerId), eq(offer.status, "pending")))
        .returning({ id: offer.id, sellerId: offer.sellerId }),
      db.update(exchangeRequest).set({ status: "accepted", acceptedAt: now })
        .where(and(eq(exchangeRequest.id, o.requestId), eq(exchangeRequest.status, "open"))),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) return ALREADY_ACCEPTED;
    throw e;
  }
  if (!accepted.length) return ALREADY_ACCEPTED;

  // after commit; sendExchangeEmail never throws
  const sellerIds = [accepted[0].sellerId, ...closed.map((c) => c.sellerId)];
  const sellers = new Map((await db.select({ id: user.id, email: user.email, name: user.name }).from(user)
    .where(inArray(user.id, sellerIds))).map((s) => [s.id, s]));
  const winner = sellers.get(accepted[0].sellerId);
  if (winner) await sendExchangeEmail("offer-accepted", winner, { REQUEST: o.description, BUYER: buyer.name.split(" ")[0] }, `offer-accepted/${offerId}`);
  for (const c of closed) {
    const s = sellers.get(c.sellerId);
    if (s) await sendExchangeEmail("offer-closed", s, { REQUEST: o.description }, `offer-closed/${c.id}`);
  }
  return null;
}

/** The thread of an accepted offer is open to its seller and the request's buyer, while verified. */
export async function canAccessThread(userId: string, offerId: string): Promise<boolean> {
  if (!(await verifiedMember(userId))) return false;
  const [o] = await db.select({ status: offer.status, sellerId: offer.sellerId, buyerId: exchangeRequest.buyerId })
    .from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, offerId));
  return o?.status === "accepted" && (o.sellerId === userId || o.buyerId === userId);
}

export async function sendMessage(userId: string, offerId: string, body: unknown): Promise<string | null> {
  if (!(await canAccessThread(userId, offerId))) return "You can't message in this thread.";
  const text = str(body);
  if (!text || text.length > 2000) return "Messages must be 1 to 2000 characters.";
  const [m] = await db.insert(message).values({ offerId, senderId: userId, body: text })
    .returning({ id: message.id, senderId: message.senderId, body: message.body, createdAt: message.createdAt });
  await notifyThread(offerId, m); // never throws: the message is saved either way
  return null;
}

const buyerU = alias(user, "buyer");
const sellerU = alias(user, "seller");

/** The chat for an accepted offer, or null if the user may not see it. */
export async function threadFor(userId: string, offerId: string) {
  if (!(await canAccessThread(userId, offerId))) return null;
  const [t] = await db.select({
    offerId: offer.id, priceCents: offer.priceCents, details: offer.details, pickupSuburb: offer.pickupSuburb,
    requestId: exchangeRequest.id, description: exchangeRequest.description, category: exchangeRequest.category,
    buyerId: buyerU.id, buyerFirstName: firstName(buyerU.name), buyerSuburb: buyerU.homeSuburb,
    sellerId: sellerU.id, sellerFirstName: firstName(sellerU.name), sellerSuburb: sellerU.homeSuburb,
  }).from(offer)
    .innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
    .innerJoin(buyerU, eq(exchangeRequest.buyerId, buyerU.id))
    .innerJoin(sellerU, eq(offer.sellerId, sellerU.id))
    .where(eq(offer.id, offerId));
  const isBuyer = t.buyerId === userId;
  const messages = await db.select({ id: message.id, senderId: message.senderId, body: message.body, createdAt: message.createdAt })
    .from(message).where(eq(message.offerId, offerId)).orderBy(message.createdAt);
  return {
    offer: { id: t.offerId, priceCents: t.priceCents, details: t.details, pickupSuburb: t.pickupSuburb },
    request: { id: t.requestId, description: t.description, category: t.category },
    isBuyer,
    other: isBuyer
      ? { id: t.sellerId, firstName: t.sellerFirstName, suburb: t.sellerSuburb }
      : { id: t.buyerId, firstName: t.buyerFirstName, suburb: t.buyerSuburb },
    messages,
  };
}

/** Messages inbox: every accepted offer the user is part of, newest activity first. */
export async function listThreads(userId: string) {
  const lastBody = sql<string | null>`(select ${message.body} from ${message} where ${message.offerId} = ${offer.id} order by ${message.createdAt} desc limit 1)`;
  const lastAt = sql<Date | null>`(select max(${message.createdAt}) from ${message} where ${message.offerId} = ${offer.id})`.mapWith(message.createdAt); // column decoder: the raw string has no zone and is UTC
  const rows = await db.select({
    offerId: offer.id, priceCents: offer.priceCents, requestId: exchangeRequest.id, description: exchangeRequest.description,
    buyerId: exchangeRequest.buyerId, buyerFirstName: firstName(buyerU.name), sellerFirstName: firstName(sellerU.name),
    acceptedAt: offer.decidedAt, lastMessage: lastBody, lastMessageAt: lastAt,
  }).from(offer)
    .innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
    .innerJoin(buyerU, eq(exchangeRequest.buyerId, buyerU.id))
    .innerJoin(sellerU, eq(offer.sellerId, sellerU.id))
    .where(and(eq(offer.status, "accepted"), or(eq(offer.sellerId, userId), eq(exchangeRequest.buyerId, userId))))
    .orderBy(sql`coalesce(${lastAt}, ${offer.decidedAt}) desc`);
  return rows.map(({ buyerId, buyerFirstName, sellerFirstName, ...r }) => ({
    ...r,
    isBuyer: buyerId === userId,
    otherFirstName: buyerId === userId ? sellerFirstName : buyerFirstName,
  }));
}

// columns spelled out: drizzle drops table names in single-table selects, which made this compare offer.request_id = offer.id
const offerCount = sql<number>`(select count(*) from "offer" where "offer"."request_id" = "exchange_request"."id")`.mapWith(Number);

/**
 * Open requests within `radiusKm` of the viewer's home suburb, nearest first, excluding the viewer's own.
 * Discover and the Map share this (each row has the suburb centroid lat/lng). Empty if the viewer has no suburb.
 */
export async function listFeed(
  viewer: { id: string; homeLat?: number | null; homeLng?: number | null },
  opts: { radiusKm?: unknown; category?: unknown } = {},
) {
  if (viewer.homeLat == null || viewer.homeLng == null) return [];
  const r = Number(opts.radiusKm ?? DEFAULT_RADIUS_KM);
  const radiusKm = Number.isFinite(r) ? Math.min(50, Math.max(1, r)) : DEFAULT_RADIUS_KM;
  const category = (CATEGORIES as readonly unknown[]).includes(opts.category) ? (opts.category as Category) : null;
  // haversine, Earth radius 6371 km
  const distance = sql<number>`6371 * 2 * asin(sqrt(
    power(sin(radians(${exchangeRequest.lat} - ${viewer.homeLat}) / 2), 2) +
    cos(radians(${viewer.homeLat})) * cos(radians(${exchangeRequest.lat})) *
    power(sin(radians(${exchangeRequest.lng} - ${viewer.homeLng}) / 2), 2)))`.mapWith(Number);

  // shortcut: nearest 50 open requests, add pagination when the pilot has more
  return db.select({
    id: exchangeRequest.id, category: exchangeRequest.category, partNumber: exchangeRequest.partNumber,
    description: exchangeRequest.description, photoUrl: exchangeRequest.photoUrl, suburb: exchangeRequest.suburb,
    lat: exchangeRequest.lat, lng: exchangeRequest.lng, createdAt: exchangeRequest.createdAt,
    buyerFirstName: firstName(user.name), distanceKm: distance, offerCount,
  }).from(exchangeRequest).innerJoin(user, eq(exchangeRequest.buyerId, user.id))
    .where(and(
      eq(exchangeRequest.status, "open"),
      ne(exchangeRequest.buyerId, viewer.id),
      category ? eq(exchangeRequest.category, category) : undefined,
      sql`${distance} <= ${radiusKm}`,
    ))
    .orderBy(distance, desc(exchangeRequest.createdAt))
    .limit(50);
}

export function myRequests(userId: string) {
  return db.select({
    id: exchangeRequest.id, category: exchangeRequest.category, description: exchangeRequest.description,
    suburb: exchangeRequest.suburb, status: exchangeRequest.status, createdAt: exchangeRequest.createdAt, offerCount,
  }).from(exchangeRequest).where(eq(exchangeRequest.buyerId, userId)).orderBy(desc(exchangeRequest.createdAt));
}

export function myOffers(userId: string) {
  return db.select({
    id: offer.id, priceCents: offer.priceCents, status: offer.status, createdAt: offer.createdAt,
    requestId: exchangeRequest.id, description: exchangeRequest.description, suburb: exchangeRequest.suburb,
  }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
    .where(eq(offer.sellerId, userId)).orderBy(desc(offer.createdAt));
}

/** A request with the offers the viewer may see: the buyer sees all, anyone else only their own. Null if unknown. */
export async function getRequestForViewer(viewerId: string, requestId: string) {
  const [req] = await db.select({
    id: exchangeRequest.id, buyerId: exchangeRequest.buyerId, category: exchangeRequest.category,
    partNumber: exchangeRequest.partNumber, description: exchangeRequest.description, photoUrl: exchangeRequest.photoUrl,
    suburb: exchangeRequest.suburb, lat: exchangeRequest.lat, lng: exchangeRequest.lng, status: exchangeRequest.status,
    createdAt: exchangeRequest.createdAt, acceptedAt: exchangeRequest.acceptedAt, buyerFirstName: firstName(user.name),
  }).from(exchangeRequest).innerJoin(user, eq(exchangeRequest.buyerId, user.id)).where(eq(exchangeRequest.id, requestId));
  if (!req) return null;
  const isBuyer = req.buyerId === viewerId;
  const offers = await db.select({
    id: offer.id, sellerId: offer.sellerId, priceCents: offer.priceCents, details: offer.details,
    pickupSuburb: offer.pickupSuburb, status: offer.status, createdAt: offer.createdAt,
    sellerFirstName: firstName(user.name), sellerSuburb: user.homeSuburb,
  }).from(offer).innerJoin(user, eq(offer.sellerId, user.id))
    .where(and(eq(offer.requestId, requestId), isBuyer ? undefined : eq(offer.sellerId, viewerId)))
    .orderBy(offer.createdAt);
  return { request: req, isBuyer, offers };
}
