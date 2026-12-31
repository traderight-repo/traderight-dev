import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { exchangeRequest, notification, offer, user } from "@/db/schema";
import { type ExchangeEmail, sendExchangeEmail } from "@/lib/email";
import { sendPush } from "@/lib/push";
import { notifyUser } from "@/lib/realtime";

// In-app notifications (the bell), Web Push to their devices, plus the matching email. Writes happen after the event is committed and never throw.

export type NotificationKind = ExchangeEmail | "licence-approved";
type Member = { id: string; email: string; name: string };

/** Absolute link into the app. BETTER_AUTH_URL is the deployed origin (better-auth builds VERIFY_URL/RESET_URL from it). */
export const appUrl = (path: string) => `${process.env.BETTER_AUTH_URL}${path}`;

// the email variable each screen's link goes in
const urlVar = (href: string) =>
  href.startsWith("/exchange/threads/") ? "THREAD_URL" : href.startsWith("/exchange/requests/") ? "REQUEST_URL" : href === "/licence" ? "LICENCE_URL" : "APP_URL";

const EVENT = { id: notification.id, kind: notification.kind, title: notification.title, href: notification.href, category: notification.category, createdAt: notification.createdAt };

/**
 * Records an in-app notification, pushes it live on `private-user-<id>` (event `notification`), and sends the `kind`
 * email when `emailKey` is given (the email also gets the href as an absolute *_URL). Never throws.
 */
export async function notify(
  to: Member,
  kind: NotificationKind,
  opts: { title: string; href: string; category?: string; emailVars?: Record<string, string>; emailKey?: string; email?: boolean },
): Promise<void> {
  try {
    const [n] = await db.insert(notification).values({ userId: to.id, kind, title: opts.title, href: opts.href, category: opts.category }).returning(EVENT);
    await notifyUser(to.id, n);
  } catch (e) {
    console.error("notification failed", kind, to.id, e);
  }
  await sendPush(to.id, { title: opts.title, href: opts.href }); // never throws
  if (opts.email !== false && opts.emailKey && kind !== "licence-approved") {
    await sendExchangeEmail(kind, to, { ...opts.emailVars, [urlVar(opts.href)]: appUrl(opts.href) }, opts.emailKey);
  }
}

/** A request description for a notification title: whitespace collapsed, cut at `max` characters with "…" only if longer. */
export function snippet(text: string, max = 20): string {
  const s = text.trim().replace(/\s+/g, " ");
  return s.length > max ? s.slice(0, max).trimEnd() + "…" : s;
}

/** Keeps work alive after the response on Vercel; outside a request (tests, scripts) after() throws and the promise just runs. */
export function inBackground(p: Promise<unknown>) {
  try {
    after(p);
  } catch {
    void p;
  }
}

const MESSAGE_EMAIL_GAP = sql`now() - interval '30 minutes'`;

/**
 * After a chat message is saved: refresh the recipient's one unread "new-message" notification for the thread, and email
 * them at most once per thread per 30 minutes (claimed atomically on the offer, so concurrent messages send one email).
 * Never throws.
 */
export async function notifyNewMessage(offerId: string, senderId: string, body: string): Promise<void> {
  try {
    const [t] = await db.select({
      sellerId: offer.sellerId, buyerId: exchangeRequest.buyerId, description: exchangeRequest.description,
      category: exchangeRequest.category, quantity: exchangeRequest.quantity,
    })
      .from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, offerId));
    if (!t || (senderId !== t.buyerId && senderId !== t.sellerId)) return;
    const toBuyer = senderId === t.sellerId;
    const people = new Map((await db.select({ id: user.id, email: user.email, name: user.name }).from(user)
      .where(inArray(user.id, [t.buyerId, t.sellerId]))).map((m) => [m.id, m]));
    const sender = people.get(senderId), to = people.get(toBuyer ? t.buyerId : t.sellerId);
    if (!sender || !to) return;
    const other = sender.name.split(" ")[0];
    const href = `/exchange/threads/${offerId}`;
    const title = `${other} sent you a message about "${snippet(t.description)}"`;

    const unreadOfThread = and(eq(notification.userId, to.id), eq(notification.kind, "new-message"), eq(notification.href, href), isNull(notification.readAt));
    let [n] = await db.update(notification).set({ title, createdAt: sql`now()` }).where(unreadOfThread).returning(EVENT);
    if (!n) [n] = await db.insert(notification).values({ userId: to.id, kind: "new-message", title, href, category: t.category }).returning(EVENT);
    await notifyUser(to.id, n);
    await sendPush(to.id, { title, href }); // unthrottled, unlike the email below; never throws

    const col = toBuyer ? offer.buyerMessageEmailAt : offer.sellerMessageEmailAt;
    const claimed = await db.update(offer).set(toBuyer ? { buyerMessageEmailAt: sql`now()` } : { sellerMessageEmailAt: sql`now()` })
      .where(and(eq(offer.id, offerId), or(isNull(col), lt(col, MESSAGE_EMAIL_GAP)))).returning({ id: offer.id });
    if (!claimed.length) return;
    await sendExchangeEmail("new-message", to, {
      OTHER: other, REQUEST: t.description, QUANTITY: String(t.quantity),
      MESSAGE: body.length > 140 ? body.slice(0, 139) + "…" : body,
      THREAD_URL: appUrl(href),
    }, `new-message/${offerId}/${to.id}/${Date.now()}`);
  } catch (e) {
    console.error("new-message notification failed", offerId, e);
  }
}

/** The bell list, newest first. */
export function listNotifications(userId: string, limit = 20) {
  return db.select({ ...EVENT, readAt: notification.readAt }).from(notification)
    .where(eq(notification.userId, userId)).orderBy(desc(notification.createdAt)).limit(Math.min(100, Math.max(1, limit)));
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(notification)
    .where(and(eq(notification.userId, userId), isNull(notification.readAt)));
  return n;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await db.update(notification).set({ readAt: sql`now()` }).where(and(eq(notification.userId, userId), isNull(notification.readAt)));
}

/** Scoped to the owner: another member's id changes nothing. */
export async function markNotificationRead(userId: string, id: string): Promise<void> {
  await db.update(notification).set({ readAt: sql`now()` })
    .where(and(eq(notification.id, id), eq(notification.userId, userId), isNull(notification.readAt)));
}
