import { and, eq } from "drizzle-orm";
import { sendNotification } from "web-push";
import { db } from "@/db";
import { pushSubscription } from "@/db/schema";

// Web Push to members' browsers. Pusher keeps the open tab live; this reaches them when it's closed.

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, EMAIL_FROM } = process.env;
export const pushEnabled = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
// push services contact this address about abuse; EMAIL_FROM may be "Name <addr>". Passed per send so a bad value
// fails inside sendPush's try instead of crashing every route at import.
const vapidDetails = { subject: `mailto:${EMAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? EMAIL_FROM}`, publicKey: VAPID_PUBLIC_KEY!, privateKey: VAPID_PRIVATE_KEY! };

export type BrowserSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

/** The browser's PushSubscription.toJSON(), checked: it comes from the client. */
export function parseSubscription(body: unknown): BrowserSubscription | null {
  const b = body as Partial<BrowserSubscription> | null;
  const endpoint = b?.endpoint, p256dh = b?.keys?.p256dh, auth = b?.keys?.auth;
  if (typeof endpoint !== "string" || typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (!p256dh || !auth || endpoint.length > 2048 || p256dh.length > 256 || auth.length > 256) return null;
  try {
    if (new URL(endpoint).protocol !== "https:") return null;
  } catch {
    return null;
  }
  return { endpoint, keys: { p256dh, auth } };
}

/** One row per endpoint; a browser that signs in as someone else moves to that member. */
export async function savePushSubscription(userId: string, s: BrowserSubscription) {
  const row = { userId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth };
  await db.insert(pushSubscription).values(row)
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: { userId, p256dh: row.p256dh, auth: row.auth } });
}

/** Scoped to the owner: another member's endpoint changes nothing. */
export async function deletePushSubscription(userId: string, endpoint: string) {
  await db.delete(pushSubscription).where(and(eq(pushSubscription.userId, userId), eq(pushSubscription.endpoint, endpoint)));
}

/** Sends `{title, href}` to every device of the member. Gone subscriptions (404/410) are deleted. Never throws. */
export async function sendPush(userId: string, payload: { title: string; href: string }): Promise<void> {
  if (!pushEnabled) return;
  try {
    const subs = await db.select().from(pushSubscription).where(eq(pushSubscription.userId, userId));
    const body = JSON.stringify(payload);
    await Promise.all(subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24, vapidDetails });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.delete(pushSubscription).where(eq(pushSubscription.id, s.id));
        else console.error("push failed", userId, status, e);
      }
    }));
  } catch (e) {
    console.error("push failed", userId, e);
  }
}
