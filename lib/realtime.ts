import Pusher from "pusher";

// server-only: uses PUSHER_SECRET. Postgres is the source of truth; Pusher only nudges the two participants.
const { PUSHER_APP_ID, PUSHER_SECRET, NEXT_PUBLIC_PUSHER_KEY, NEXT_PUBLIC_PUSHER_CLUSTER } = process.env;

/** False until all four Pusher env vars are set: the chat then falls back to showing messages on refresh. */
export const realtimeEnabled = Boolean(PUSHER_APP_ID && PUSHER_SECRET && NEXT_PUBLIC_PUSHER_KEY && NEXT_PUBLIC_PUSHER_CLUSTER);

const pusher = realtimeEnabled
  ? new Pusher({
      appId: PUSHER_APP_ID!,
      key: NEXT_PUBLIC_PUSHER_KEY!,
      secret: PUSHER_SECRET!,
      cluster: NEXT_PUBLIC_PUSHER_CLUSTER!,
      useTLS: true,
    })
  : null;
if (!pusher) console.info("realtime disabled: Pusher env vars not set");

/** Push a saved message to the thread's two participants. Never throws: the message is already saved. */
export async function notifyThread(
  offerId: string,
  message: { id: string; senderId: string; body: string; createdAt: Date | string },
): Promise<void> {
  if (!pusher) return;
  try {
    await pusher.trigger(`private-thread-${offerId}`, "new-message", message);
  } catch (e) {
    console.error("realtime notify failed", offerId, e);
  }
}

export type NotificationEvent = { id: string; kind: string; title: string; href: string; category?: string | null; createdAt: Date | string };

/** Push a new (or refreshed) notification to `private-user-<id>`, event `notification`. Never throws: the row is already saved. */
export async function notifyUser(userId: string, n: NotificationEvent): Promise<void> {
  if (!pusher) return;
  try {
    await pusher.trigger(`private-user-${userId}`, "notification", n);
  } catch (e) {
    console.error("realtime user notify failed", userId, e);
  }
}

/** The user id in `private-user-<id>`, or null for any other channel name. */
export function userIdFromChannel(channel: string): string | null {
  return /^private-user-([A-Za-z0-9_-]+)$/.exec(channel)?.[1] ?? null;
}

/** The offer id in `private-thread-<id>`, or null for any other channel name. */
export function threadIdFromChannel(channel: string): string | null {
  return /^private-thread-([A-Za-z0-9_-]+)$/.exec(channel)?.[1] ?? null;
}

/** Pusher's auth response for a private channel. Check access to the thread (or that it's the caller's own user channel) before calling this. */
export function authorizeChannel(socketId: string, channel: string) {
  if (!pusher) throw new Error("realtime disabled: Pusher env vars not set");
  return pusher.authorizeChannel(socketId, channel);
}
