"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const POLL_MS = 30_000;

/**
 * Keeps the header badges and bell list live: a push on `private-user-<id>` re-renders the layout (counts and list come
 * from the server). Without Pusher keys it re-fetches every 30s while the tab is visible.
 */
export function LiveUpdates({ userId }: { userId: string }) {
  const router = useRouter();
  useEffect(() => {
    if (KEY && CLUSTER) {
      // shortcut: a second Pusher connection on chat pages (chat.tsx opens its own); share one client if connection limits bite
      let client: import("pusher-js").default | undefined;
      let gone = false;
      import("pusher-js").then(({ default: Pusher }) => {
        if (gone) return;
        client = new Pusher(KEY, { cluster: CLUSTER, channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" } });
        client.subscribe(`private-user-${userId}`).bind("notification", () => router.refresh());
      });
      return () => {
        gone = true;
        client?.disconnect();
      };
    }
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [userId, router]);
  return null;
}
