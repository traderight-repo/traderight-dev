import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { exchangeRequest, message, notification, offer, user } from "@/db/schema";
import { inBackground, notify, notifyNewMessage, snippet } from "@/lib/notifications";
import { avatarSrc, requestPhotoSrc } from "@/lib/photos";
import { notifyThread } from "@/lib/realtime";
import { findSuburb } from "@/lib/suburbs";
import { CATEGORIES, type Category, isCategory } from "@/lib/categories";

// Exchange business rules. Writes return an error message (or null); reads never expose another member's
// email or phone, only their first name and suburb.

export { CATEGORIES, type Category };

export const DEFAULT_RADIUS_KM = 15;
const NOT_ACTIVE_MEMBER = "Your account can't do that right now.";
const ALREADY_ACCEPTED = "This request already has an accepted offer.";
const NOT_ACTIVE = "This exchange is no longer active.";

const firstName = (name: unknown) => sql<string>`split_part(${name}, ' ', 1)`;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** "3" → 3; null unless a whole number from 1 to 999. Blank or missing means 1. */
export function parseQuantity(input: unknown): number | null {
  const s = input == null ? "" : str(String(input));
  if (!s) return 1;
  return /^\d{1,3}$/.test(s) && Number(s) >= 1 ? Number(s) : null;
}

// request columns every offer/request notification needs: category for the bell, REQUEST/QUANTITY for the email
const ABOUT = { description: exchangeRequest.description, quantity: exchangeRequest.quantity, category: exchangeRequest.category };
const reqVars = (r: { description: string; quantity: number }) => ({ REQUEST: r.description, QUANTITY: String(r.quantity) });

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
async function activeMember(userId: string) {
  const [m] = await db.select({
    id: user.id, name: user.name, email: user.email, status: user.verificationStatus,
    homeRegion: user.homeRegion, homeSuburb: user.homeSuburb, homeLat: user.homeLat, homeLng: user.homeLng,
  }).from(user).where(eq(user.id, userId));
  return m?.status === "verified" || m?.status === "pending" ? m : null; // pending: licence not checked yet, still trades (with a badge)
}

export async function requireActiveMember(userId: string): Promise<string | null> {
  return (await activeMember(userId)) ? null : NOT_ACTIVE_MEMBER;
}

/** For members who registered before suburbs existed. Returns an error message, or null. */
export async function setHomeSuburb(userId: string, suburbName: string): Promise<string | null> {
  const s = findSuburb(suburbName);
  if (!s) return "Choose your suburb from the list.";
  await db.update(user).set({ homeSuburb: s.label, homeRegion: s.state, homeLat: s.lat, homeLng: s.lng }).where(eq(user.id, userId));
  return null;
}

// only URLs our own putRequestPhoto produced, so a forged form can't embed arbitrary images
const PHOTO_URL = /^https:\/\/[a-z0-9]+\.private\.blob\.vercel-storage\.com\/requests\/[\w-]+\/[\w-]+\.jpg$/i;

/**
 * Posts a request at the buyer's home suburb. Pass `id` when a photo was already uploaded under it
 * (putRequestPhoto(id, bytes) → photoUrl).
 */
export async function createRequest(
  userId: string,
  input: { category: unknown; description: unknown; quantity?: unknown; partNumber?: unknown; photoUrl?: string | null; id?: string },
): Promise<{ id: string } | { error: string }> {
  const buyer = await activeMember(userId);
  if (!buyer) return { error: NOT_ACTIVE_MEMBER };
  if (!buyer.homeSuburb || buyer.homeLat == null || buyer.homeLng == null) return { error: "Set your suburb first." };
  const category = str(input.category);
  if (!isCategory(category)) return { error: "Choose a category." };
  const description = str(input.description);
  if (description.length < 5 || description.length > 1000) return { error: "Describe what you need in 5 to 1000 characters." };
  const quantity = parseQuantity(input.quantity);
  if (quantity == null) return { error: "Quantity must be a whole number from 1 to 999." };
  const partNumber = str(input.partNumber);
  if (partNumber.length > 60) return { error: "Part number is too long (60 characters max)." };
  if (input.photoUrl && !PHOTO_URL.test(input.photoUrl)) return { error: "That photo couldn't be used. Try again." };

  const [row] = await db.insert(exchangeRequest).values({
    ...(input.id && { id: input.id }),
    buyerId: userId, category, description, quantity, partNumber: partNumber || null, photoUrl: input.photoUrl || null,
    region: buyer.homeRegion, suburb: buyer.homeSuburb, lat: buyer.homeLat, lng: buyer.homeLng,
  }).returning({ id: exchangeRequest.id });
  return { id: row.id };
}

export const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
};

export async function makeOffer(
  sellerId: string,
  requestId: string,
  input: { price: unknown; details: unknown; pickupSuburb: unknown },
): Promise<string | null> {
  if (!(await activeMember(sellerId))) return NOT_ACTIVE_MEMBER;
  const [req] = await db.select({
    buyerId: exchangeRequest.buyerId, status: exchangeRequest.status, hiddenAt: exchangeRequest.hiddenAt, ...ABOUT,
  }).from(exchangeRequest).where(eq(exchangeRequest.id, requestId));
  if (!req || req.hiddenAt) return "Request not found.";
  if (req.buyerId === sellerId) return "You can't make an offer on your own request.";
  if (req.status !== "open") return "This request is no longer taking offers.";
  const priceCents = parsePrice(input.price);
  if (priceCents == null) return "Enter a price from $1 to $1,000,000, e.g. 45 or 45.50.";
  const details = str(input.details);
  if (details.length < 2 || details.length > 500) return "Describe the item in 2 to 500 characters.";
  // a legacy plain WA name still resolves (findSuburb); anything else must be a known label
  const pickupSuburb = findSuburb(input.pickupSuburb)?.label;
  if (!pickupSuburb) return "Enter the pickup suburb and choose it from the list.";

  let offerId: string;
  try {
    [{ id: offerId }] = await db.insert(offer).values({ requestId, sellerId, priceCents, details, pickupSuburb }).returning({ id: offer.id });
  } catch (e) {
    if (isUniqueViolation(e)) return "You've already made an offer on this request.";
    throw e;
  }
  const [buyer] = await db.select({ id: user.id, email: user.email, name: user.name }).from(user).where(eq(user.id, req.buyerId));
  // after commit; never throws
  if (buyer) await notify(buyer, "offer-received", {
    title: `New offer of ${formatPrice(priceCents)} on "${snippet(req.description)}"`, href: `/exchange/requests/${requestId}`, category: req.category,
    emailVars: { PRICE: formatPrice(priceCents), ...reqVars(req) }, emailKey: `offer-received/${offerId}`,
  });
  return null;
}

/** Accepts one offer and closes the rest, atomically. The partial unique index offer_one_accepted is the race guard. */
export async function acceptOffer(buyerId: string, offerId: string): Promise<string | null> {
  const buyer = await activeMember(buyerId);
  if (!buyer) return NOT_ACTIVE_MEMBER;
  const [o] = await db.select({
    requestId: offer.requestId, status: offer.status, buyerId: exchangeRequest.buyerId,
    requestStatus: exchangeRequest.status, hiddenAt: offer.hiddenAt, ...ABOUT,
  }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, offerId));
  if (!o || o.buyerId !== buyerId) return "Offer not found.";
  if (o.requestStatus !== "open") return ALREADY_ACCEPTED;
  if (o.status !== "pending" || o.hiddenAt) return "This offer is no longer open.";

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

  // after commit; notify never throws
  const sellerIds = [accepted[0].sellerId, ...closed.map((c) => c.sellerId)];
  const sellers = new Map((await db.select({ id: user.id, email: user.email, name: user.name }).from(user)
    .where(inArray(user.id, sellerIds))).map((s) => [s.id, s]));
  const winner = sellers.get(accepted[0].sellerId);
  if (winner) await notify(winner, "offer-accepted", {
    title: `${first(buyer.name)} accepted your offer on "${snippet(o.description)}"`, href: `/exchange/threads/${offerId}`, category: o.category,
    emailVars: { ...reqVars(o), BUYER: first(buyer.name) }, emailKey: `offer-accepted/${offerId}`,
  });
  for (const c of closed) {
    const s = sellers.get(c.sellerId);
    // keyed per decision: a revived offer can be closed again by a later accept
    if (s) await notify(s, "offer-closed", {
      title: `The request "${snippet(o.description)}" went to another offer`, href: `/exchange/requests/${o.requestId}`, category: o.category,
      emailVars: reqVars(o), emailKey: `offer-closed/${c.id}/${now.getTime()}`,
    });
  }
  return null;
}

// guards for the second statement of a batch: it only fires if the first one changed the row
const offerIs = (offerId: string, status: string) =>
  sql`exists (select 1 from "offer" where "offer"."id" = ${offerId} and "offer"."status" = ${status})`;
const requestIs = (requestId: string, status: string) =>
  sql`exists (select 1 from "exchange_request" where "exchange_request"."id" = ${requestId} and "exchange_request"."status" = ${status})`;

async function exchangeOf(offerId: string) {
  const [o] = await db.select({
    requestId: offer.requestId, status: offer.status, sellerId: offer.sellerId, buyerId: exchangeRequest.buyerId, ...ABOUT,
  }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, offerId));
  return o;
}

const contacts = async (ids: string[]) =>
  new Map((await db.select({ id: user.id, email: user.email, name: user.name }).from(user).where(inArray(user.id, ids))).map((m) => [m.id, m]));
const first = (name: string) => name.split(" ")[0];

/**
 * Records the caller's confirmation that an accepted exchange happened; the second confirmation completes it.
 * Both offer and request become `completed`, exactly once even if both confirm at the same moment.
 */
export async function confirmCompletion(userId: string, offerId: string): Promise<string | null> {
  if (!(await activeMember(userId))) return NOT_ACTIVE_MEMBER;
  const o = await exchangeOf(offerId);
  if (!o || (o.buyerId !== userId && o.sellerId !== userId)) return "Exchange not found.";
  if (o.status !== "accepted") return NOT_ACTIVE;
  const isBuyer = o.buyerId === userId;
  const now = new Date();
  const mine = await db.update(offer).set(isBuyer ? { buyerConfirmedAt: now } : { sellerConfirmedAt: now })
    .where(and(eq(offer.id, offerId), eq(offer.status, "accepted"), isNull(isBuyer ? offer.buyerConfirmedAt : offer.sellerConfirmedAt)))
    .returning({ id: offer.id });
  if (!mine.length) return (await exchangeOf(offerId))?.status === "accepted" ? "You've already confirmed this exchange." : NOT_ACTIVE;

  // only the caller whose update returns the row completes it and sends the completed emails
  const [completed] = await db.batch([
    db.update(offer).set({ status: "completed", completedAt: now })
      .where(and(eq(offer.id, offerId), eq(offer.status, "accepted"), isNotNull(offer.buyerConfirmedAt), isNotNull(offer.sellerConfirmedAt)))
      .returning({ id: offer.id }),
    db.update(exchangeRequest).set({ status: "completed", completedAt: now })
      .where(and(eq(exchangeRequest.id, o.requestId), eq(exchangeRequest.status, "accepted"), offerIs(offerId, "completed"))),
  ]);

  // after commit; notify never throws
  const m = await contacts([o.buyerId, o.sellerId]);
  const me = m.get(userId), other = m.get(isBuyer ? o.sellerId : o.buyerId);
  if (!me || !other) return null;
  const href = `/exchange/threads/${offerId}`;
  if (completed.length) {
    for (const [to, from] of [[me, other], [other, me]]) {
      await notify(to, "exchange-completed", {
        title: `Your exchange with ${first(from.name)} for "${snippet(o.description)}" is complete. Leave a review.`, href, category: o.category,
        emailVars: { ...reqVars(o), OTHER: first(from.name) }, emailKey: `exchange-completed/${offerId}/${to.id}`,
      });
    }
  } else {
    await notify(other, "exchange-confirm-requested", {
      title: `${first(me.name)} marked "${snippet(o.description)}" complete. Please confirm.`, href, category: o.category,
      emailVars: { ...reqVars(o), OTHER: first(me.name) }, emailKey: `exchange-confirm/${offerId}`,
    });
  }
  return null;
}

/** Either member records that an accepted exchange didn't go ahead; the buyer may then reopen the request. */
export async function cancelExchange(userId: string, offerId: string, reason?: unknown): Promise<string | null> {
  if (!(await activeMember(userId))) return NOT_ACTIVE_MEMBER;
  const why = str(reason);
  if (why.length > 300) return "Keep the reason to 300 characters.";
  const o = await exchangeOf(offerId);
  if (!o || (o.buyerId !== userId && o.sellerId !== userId)) return "Exchange not found.";
  if (o.status !== "accepted") return NOT_ACTIVE;

  const now = new Date();
  const [cancelled] = await db.batch([
    db.update(offer).set({ status: "cancelled", cancelledAt: now, cancelledBy: userId, cancelReason: why || null })
      .where(and(eq(offer.id, offerId), eq(offer.status, "accepted"))).returning({ id: offer.id }),
    db.update(exchangeRequest).set({ status: "cancelled" })
      .where(and(eq(exchangeRequest.id, o.requestId), eq(exchangeRequest.status, "accepted"), offerIs(offerId, "cancelled"))),
  ]);
  if (!cancelled.length) return NOT_ACTIVE;

  const m = await contacts([o.buyerId, o.sellerId]);
  const me = m.get(userId), other = m.get(o.buyerId === userId ? o.sellerId : o.buyerId);
  if (me && other) await notify(other, "exchange-cancelled", {
    title: `${first(me.name)} said "${snippet(o.description)}" didn't go ahead`, href: `/exchange/threads/${offerId}`, category: o.category,
    emailVars: { ...reqVars(o), OTHER: first(me.name) }, emailKey: `exchange-cancelled/${offerId}`,
  });
  return null;
}

/**
 * After an exchange didn't go ahead, the buyer reopens the request: the failed offer stays cancelled and the
 * offers its acceptance closed (same decidedAt, written by acceptOffer) go back to pending.
 */
export async function reopenRequest(buyerId: string, requestId: string): Promise<string | null> {
  if (!(await activeMember(buyerId))) return NOT_ACTIVE_MEMBER;
  const [req] = await db.select({
    buyerId: exchangeRequest.buyerId, status: exchangeRequest.status, closedAt: exchangeRequest.closedAt, ...ABOUT,
  }).from(exchangeRequest).where(eq(exchangeRequest.id, requestId));
  if (!req || req.buyerId !== buyerId) return "Request not found.";
  const CANT = "This request can't be reopened.";
  if (req.status !== "cancelled" || req.closedAt) return CANT;
  const [failed] = await db.select({ decidedAt: offer.decidedAt }).from(offer)
    .where(and(eq(offer.requestId, requestId), eq(offer.status, "cancelled"))).orderBy(desc(offer.cancelledAt)).limit(1);
  if (!failed?.decidedAt) return CANT;

  const now = new Date();
  const [reopened, revived] = await db.batch([
    db.update(exchangeRequest).set({ status: "open", acceptedAt: null })
      .where(and(eq(exchangeRequest.id, requestId), eq(exchangeRequest.status, "cancelled"), isNull(exchangeRequest.closedAt)))
      .returning({ id: exchangeRequest.id }),
    db.update(offer).set({ status: "pending", decidedAt: null })
      .where(and(eq(offer.requestId, requestId), eq(offer.status, "closed"), eq(offer.decidedAt, failed.decidedAt), requestIs(requestId, "open")))
      .returning({ id: offer.id, sellerId: offer.sellerId }),
  ]);
  if (!reopened.length) return CANT;

  const sellers = revived.length ? await contacts(revived.map((r) => r.sellerId)) : new Map();
  for (const r of revived) {
    const s = sellers.get(r.sellerId);
    if (s) await notify(s, "offer-reopened", {
      title: `Your offer on "${snippet(req.description)}" is open again`, href: `/exchange/requests/${requestId}`, category: req.category,
      emailVars: reqVars(req), emailKey: `offer-reopened/${r.id}/${now.getTime()}`,
    });
  }
  return null;
}

/** The buyer closes an open request: it becomes cancelled (for good) and its pending offers closed. */
export async function closeRequest(buyerId: string, requestId: string): Promise<string | null> {
  if (!(await activeMember(buyerId))) return NOT_ACTIVE_MEMBER;
  const [req] = await db.select({ buyerId: exchangeRequest.buyerId, status: exchangeRequest.status, ...ABOUT })
    .from(exchangeRequest).where(eq(exchangeRequest.id, requestId));
  if (!req || req.buyerId !== buyerId) return "Request not found.";
  if (req.status !== "open") return "This request is no longer open.";

  const now = new Date();
  const [closedReq, closed] = await db.batch([
    db.update(exchangeRequest).set({ status: "cancelled", closedAt: now })
      .where(and(eq(exchangeRequest.id, requestId), eq(exchangeRequest.status, "open"))).returning({ id: exchangeRequest.id }),
    db.update(offer).set({ status: "closed", decidedAt: now })
      .where(and(eq(offer.requestId, requestId), eq(offer.status, "pending"), requestIs(requestId, "cancelled")))
      .returning({ id: offer.id, sellerId: offer.sellerId }),
  ]);
  if (!closedReq.length) return "This request is no longer open.";

  const sellers = closed.length ? await contacts(closed.map((c) => c.sellerId)) : new Map();
  for (const c of closed) {
    const s = sellers.get(c.sellerId);
    if (s) await notify(s, "offer-closed", {
      title: `The request "${snippet(req.description)}" is closed`, href: `/exchange/requests/${requestId}`, category: req.category,
      emailVars: reqVars(req), emailKey: `offer-closed/${c.id}/${now.getTime()}`,
    });
  }
  return null;
}

const EXCHANGE_STATUSES = ["accepted", "completed", "cancelled"]; // offers that became an exchange
const THREAD_STATUSES = ["pending", "closed", ...EXCHANGE_STATUSES]; // every offer has a thread
// an admin-hidden offer keeps its thread only once it became an exchange (same rule as getRequestForViewer)
const notHidden = or(isNull(offer.hiddenAt), inArray(offer.status, EXCHANGE_STATUSES));

/** The caller's thread: its status, and whether messages may be sent. Null unless the caller is an active (verified or pending) participant. */
async function threadState(userId: string, offerId: string) {
  if (!(await activeMember(userId))) return null;
  const [o] = await db.select({
    status: offer.status, sellerId: offer.sellerId, buyerId: exchangeRequest.buyerId,
    requestStatus: exchangeRequest.status, requestHiddenAt: exchangeRequest.hiddenAt,
  }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(and(eq(offer.id, offerId), notHidden));
  if (!o || (o.sellerId !== userId && o.buyerId !== userId) || !THREAD_STATUSES.includes(o.status)) return null;
  const canSend = o.status === "accepted" || o.status === "completed"
    || (o.status === "pending" && o.requestStatus === "open" && !o.requestHiddenAt);
  return { status: o.status, canSend };
}

/** Every offer has a thread, readable by its seller and the request's buyer while active (verified or pending) (so they can talk before accepting). */
export async function canAccessThread(userId: string, offerId: string): Promise<boolean> {
  return (await threadState(userId, offerId)) != null;
}

/** Messages may be sent while the offer is pending on an open request, accepted or completed; closed and cancelled ones are read-only. */
export async function canSendInThread(userId: string, offerId: string): Promise<boolean> {
  return (await threadState(userId, offerId))?.canSend ?? false;
}

export async function sendMessage(userId: string, offerId: string, body: unknown): Promise<string | null> {
  if (!(await canSendInThread(userId, offerId))) return "You can't message in this thread.";
  const text = str(body);
  if (!text || text.length > 2000) return "Messages must be 1 to 2000 characters.";
  const [m] = await db.insert(message).values({ offerId, senderId: userId, body: text })
    .returning({ id: message.id, senderId: message.senderId, body: message.body, createdAt: message.createdAt });
  await notifyThread(offerId, m); // never throws: the message is saved either way
  inBackground(notifyNewMessage(offerId, userId, text)); // bell + throttled email, after the response
  return null;
}

const buyerU = alias(user, "buyer");
const sellerU = alias(user, "seller");

/** The chat and lifecycle state of an exchange, or null if the user may not see it. */
export async function threadFor(userId: string, offerId: string) {
  if (!(await canAccessThread(userId, offerId))) return null;
  const [t] = await db.select({
    offerId: offer.id, priceCents: offer.priceCents, details: offer.details, pickupSuburb: offer.pickupSuburb,
    requestId: exchangeRequest.id, description: exchangeRequest.description, category: exchangeRequest.category, requestClosedAt: exchangeRequest.closedAt,
    buyerId: buyerU.id, buyerFirstName: firstName(buyerU.name), buyerSuburb: buyerU.homeSuburb, buyerImage: buyerU.image, buyerStatus: buyerU.verificationStatus,
    sellerId: sellerU.id, sellerFirstName: firstName(sellerU.name), sellerSuburb: sellerU.homeSuburb, sellerImage: sellerU.image, sellerStatus: sellerU.verificationStatus,
    status: offer.status, buyerConfirmedAt: offer.buyerConfirmedAt, sellerConfirmedAt: offer.sellerConfirmedAt,
    completedAt: offer.completedAt, cancelledAt: offer.cancelledAt, cancelledBy: offer.cancelledBy, cancelReason: offer.cancelReason,
    buyerLastReadAt: offer.buyerLastReadAt, sellerLastReadAt: offer.sellerLastReadAt,
  }).from(offer)
    .innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
    .innerJoin(buyerU, eq(exchangeRequest.buyerId, buyerU.id))
    .innerJoin(sellerU, eq(offer.sellerId, sellerU.id))
    .where(eq(offer.id, offerId));
  const isBuyer = t.buyerId === userId;
  const messages = await db.select({ id: message.id, senderId: message.senderId, body: message.body, createdAt: message.createdAt })
    .from(message).where(eq(message.offerId, offerId)).orderBy(message.createdAt);
  const otherLastReadAt = isBuyer ? t.sellerLastReadAt : t.buyerLastReadAt;
  const myLast = messages.findLast((m) => m.senderId === userId);
  return {
    offer: { id: t.offerId, priceCents: t.priceCents, details: t.details, pickupSuburb: t.pickupSuburb },
    // closedAt set: the buyer closed the request (rather than accepting another offer)
    request: { id: t.requestId, description: t.description, category: t.category, closedByBuyer: t.requestClosedAt != null },
    isBuyer,
    status: t.status as "pending" | "closed" | "accepted" | "completed" | "cancelled",
    buyerConfirmedAt: t.buyerConfirmedAt, sellerConfirmedAt: t.sellerConfirmedAt, completedAt: t.completedAt,
    cancelledAt: t.cancelledAt, cancelledByMe: t.cancelledBy === userId, cancelReason: t.cancelReason,
    other: isBuyer
      ? { id: t.sellerId, firstName: t.sellerFirstName, suburb: t.sellerSuburb, image: avatarSrc(t.sellerId, t.sellerImage), status: t.sellerStatus }
      : { id: t.buyerId, firstName: t.buyerFirstName, suburb: t.buyerSuburb, image: avatarSrc(t.buyerId, t.buyerImage), status: t.buyerStatus },
    messages,
    otherLastReadAt,
    /** The other member has opened the thread since my latest message ("Seen"). */
    seenByOther: seenBy(otherLastReadAt, myLast?.createdAt),
  };
}

export const seenBy = (lastReadAt: Date | null, at: Date | undefined) => Boolean(lastReadAt && at && lastReadAt >= at);

/** Marks the thread read for the caller's side (buyer or seller) and clears its message notifications. No-op for non-participants. */
export async function markThreadRead(userId: string, offerId: string): Promise<void> {
  const isBuyerOf = sql`exists (select 1 from "exchange_request" where "exchange_request"."id" = "offer"."request_id" and "exchange_request"."buyer_id" = ${userId})`;
  // only write when there is something new to read: the thread page re-renders on every poll/refresh
  const newSince = (lastRead: typeof offer.buyerLastReadAt | typeof offer.sellerLastReadAt) => sql`exists (select 1 from ${message} where ${message.offerId} = ${offer.id}
    and ${message.senderId} <> ${userId} and ${message.createdAt} > coalesce(${lastRead}, '-infinity'::timestamp))`;
  await db.batch([
    db.update(offer).set({ sellerLastReadAt: sql`now()` }).where(and(eq(offer.id, offerId), eq(offer.sellerId, userId), newSince(offer.sellerLastReadAt))),
    db.update(offer).set({ buyerLastReadAt: sql`now()` }).where(and(eq(offer.id, offerId), isBuyerOf, newSince(offer.buyerLastReadAt))),
    db.update(notification).set({ readAt: sql`now()` }).where(and(
      eq(notification.userId, userId), eq(notification.href, `/exchange/threads/${offerId}`), eq(notification.kind, "new-message"), isNull(notification.readAt),
    )),
  ]);
}

/** Threads with a message from the other member newer than my last read: the Messages badge. */
export async function unreadThreadCount(userId: string): Promise<number> {
  // shortcut: reuses the inbox query; a dedicated count query if inboxes grow past a few hundred threads
  return (await listThreads(userId)).filter((t) => t.unread).length;
}

/** Messages inbox: every offer thread the user is part of (closed ones only if they have messages), newest activity first. */
export async function listThreads(userId: string) {
  const lastBody = sql<string | null>`(select ${message.body} from ${message} where ${message.offerId} = ${offer.id} order by ${message.createdAt} desc limit 1)`;
  const myLastRead = sql`case when ${exchangeRequest.buyerId} = ${userId} then ${offer.buyerLastReadAt} else ${offer.sellerLastReadAt} end`;
  const unread = sql<boolean>`exists (select 1 from ${message} where ${message.offerId} = ${offer.id} and ${message.senderId} <> ${userId}
    and ${message.createdAt} > coalesce(${myLastRead}, '-infinity'::timestamp))`;
  const lastAt = sql<Date | null>`(select max(${message.createdAt}) from ${message} where ${message.offerId} = ${offer.id})`.mapWith(message.createdAt); // column decoder: the raw string has no zone and is UTC
  const rows = await db.select({
    offerId: offer.id, priceCents: offer.priceCents, requestId: exchangeRequest.id, description: exchangeRequest.description,
    buyerId: exchangeRequest.buyerId, sellerId: offer.sellerId, buyerFirstName: firstName(buyerU.name), sellerFirstName: firstName(sellerU.name),
    buyerImage: buyerU.image, sellerImage: sellerU.image, buyerStatus: buyerU.verificationStatus, sellerStatus: sellerU.verificationStatus,
    decidedAt: sql<Date>`coalesce(${offer.decidedAt}, ${offer.createdAt})`.mapWith(offer.createdAt), status: offer.status, lastMessage: lastBody, lastMessageAt: lastAt, unread,
  }).from(offer)
    .innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
    .innerJoin(buyerU, eq(exchangeRequest.buyerId, buyerU.id))
    .innerJoin(sellerU, eq(offer.sellerId, sellerU.id))
    .where(and(
      inArray(offer.status, THREAD_STATUSES), notHidden, or(ne(offer.status, "closed"), sql`${lastAt} is not null`),
      or(eq(offer.sellerId, userId), eq(exchangeRequest.buyerId, userId)),
    ))
    .orderBy(sql`coalesce(${lastAt}, ${offer.decidedAt}, ${offer.createdAt}) desc`);
  return rows.map(({ buyerId, sellerId, buyerFirstName, sellerFirstName, buyerImage, sellerImage, buyerStatus, sellerStatus, ...r }) => ({
    ...r,
    isBuyer: buyerId === userId,
    otherFirstName: buyerId === userId ? sellerFirstName : buyerFirstName,
    otherImage: buyerId === userId ? avatarSrc(sellerId, sellerImage) : avatarSrc(buyerId, buyerImage),
    otherStatus: buyerId === userId ? sellerStatus : buyerStatus,
  }));
}

export const FEED_PAGE_SIZE = 30;
export const FEED_MAP_LIMIT = 200;

// columns spelled out: drizzle drops table names in single-table selects, which made this compare offer.request_id = offer.id
const offerCount = sql<number>`(select count(*) from "offer" where "offer"."request_id" = "exchange_request"."id")`.mapWith(Number);

/**
 * Open requests within `radiusKm` of the viewer's home suburb, nearest first, excluding the viewer's own.
 * Discover and the Map share this (each row has the suburb centroid lat/lng). Empty if the viewer has no suburb.
 * With `page` (1–100), Discover's paging: that page of FEED_PAGE_SIZE, plus one extra row when a next page exists.
 * Without it, the Map's single view: the nearest FEED_MAP_LIMIT.
 */
export async function listFeed(
  viewer: { id: string; homeLat?: number | null; homeLng?: number | null },
  opts: { radiusKm?: unknown; category?: unknown; page?: number } = {},
) {
  if (viewer.homeLat == null || viewer.homeLng == null) return [];
  const r = Number(opts.radiusKm ?? DEFAULT_RADIUS_KM);
  const radiusKm = Number.isFinite(r) ? Math.min(50, Math.max(1, r)) : DEFAULT_RADIUS_KM;
  const category = isCategory(opts.category) ? opts.category : null;
  const page = opts.page && Math.min(100, Math.max(1, Math.trunc(opts.page)));
  // haversine, Earth radius 6371 km
  const distance = sql<number>`6371 * 2 * asin(sqrt(
    power(sin(radians(${exchangeRequest.lat} - ${viewer.homeLat}) / 2), 2) +
    cos(radians(${viewer.homeLat})) * cos(radians(${exchangeRequest.lat})) *
    power(sin(radians(${exchangeRequest.lng} - ${viewer.homeLng}) / 2), 2)))`.mapWith(Number);

  return db.select({
    id: exchangeRequest.id, category: exchangeRequest.category, partNumber: exchangeRequest.partNumber, quantity: exchangeRequest.quantity,
    description: exchangeRequest.description, photoUrl: exchangeRequest.photoUrl, suburb: exchangeRequest.suburb,
    lat: exchangeRequest.lat, lng: exchangeRequest.lng, createdAt: exchangeRequest.createdAt,
    buyerId: user.id, buyerFirstName: firstName(user.name), buyerImage: user.image, buyerStatus: user.verificationStatus, distanceKm: distance, offerCount,
  }).from(exchangeRequest).innerJoin(user, eq(exchangeRequest.buyerId, user.id))
    .where(and(
      eq(exchangeRequest.status, "open"),
      isNull(exchangeRequest.hiddenAt),
      ne(exchangeRequest.buyerId, viewer.id),
      category ? eq(exchangeRequest.category, category) : undefined,
      sql`${distance} <= ${radiusKm}`,
    ))
    .orderBy(distance, desc(exchangeRequest.createdAt), exchangeRequest.id)
    .limit(page ? FEED_PAGE_SIZE + 1 : FEED_MAP_LIMIT)
    .offset(page ? (page - 1) * FEED_PAGE_SIZE : 0)
    .then((rows) => rows.map(({ buyerId, ...r }) => ({
      ...r, photoUrl: requestPhotoSrc(r.id, r.photoUrl), buyerImage: avatarSrc(buyerId, r.buyerImage),
    })));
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

/**
 * A request with the offers the viewer may see: the buyer sees all, anyone else only their own. Null if unknown,
 * or hidden by an admin (its buyer still gets it, with `hidden: true`). Hidden offers are left out unless they
 * became an exchange, so its two members keep it. `canReopen`: the buyer may reopen after a failed exchange.
 */
export async function getRequestForViewer(viewerId: string, requestId: string) {
  const [req] = await db.select({
    id: exchangeRequest.id, buyerId: exchangeRequest.buyerId, category: exchangeRequest.category,
    partNumber: exchangeRequest.partNumber, quantity: exchangeRequest.quantity, description: exchangeRequest.description, photoUrl: exchangeRequest.photoUrl,
    suburb: exchangeRequest.suburb, lat: exchangeRequest.lat, lng: exchangeRequest.lng, status: exchangeRequest.status,
    createdAt: exchangeRequest.createdAt, acceptedAt: exchangeRequest.acceptedAt, buyerFirstName: firstName(user.name), buyerImage: user.image, buyerStatus: user.verificationStatus,
    completedAt: exchangeRequest.completedAt, closedAt: exchangeRequest.closedAt, hiddenAt: exchangeRequest.hiddenAt,
  }).from(exchangeRequest).innerJoin(user, eq(exchangeRequest.buyerId, user.id)).where(eq(exchangeRequest.id, requestId));
  if (!req) return null;
  const isBuyer = req.buyerId === viewerId;
  if (req.hiddenAt && !isBuyer) return null;
  const offers = await db.select({
    id: offer.id, sellerId: offer.sellerId, priceCents: offer.priceCents, details: offer.details,
    pickupSuburb: offer.pickupSuburb, status: offer.status, createdAt: offer.createdAt,
    sellerFirstName: firstName(user.name), sellerSuburb: user.homeSuburb, sellerImage: user.image, sellerStatus: user.verificationStatus,
  }).from(offer).innerJoin(user, eq(offer.sellerId, user.id))
    .where(and(
      eq(offer.requestId, requestId),
      isBuyer ? undefined : eq(offer.sellerId, viewerId),
      notHidden,
    ))
    .orderBy(offer.createdAt);
  return {
    request: { ...req, photoUrl: requestPhotoSrc(req.id, req.photoUrl), buyerImage: avatarSrc(req.buyerId, req.buyerImage) },
    isBuyer, hidden: req.hiddenAt != null,
    offers: offers.map((o) => ({ ...o, sellerImage: avatarSrc(o.sellerId, o.sellerImage) })),
    // only cancelExchange leaves a request cancelled without closedAt
    canReopen: isBuyer && req.status === "cancelled" && req.closedAt == null,
  };
}
