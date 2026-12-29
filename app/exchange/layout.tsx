import type { ReactNode } from "react";
import { requireLanding } from "@/lib/access";
import { unreadThreadCount } from "@/lib/exchange";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { AppChrome } from "../ui";

export const instant = false; // per-request session check; no useful static shell

// Layouts don't re-run on client navigation: pages that need the member still call requireLanding themselves.
// The header badges re-render on router.refresh(), which LiveUpdates calls on a push (or a 30s poll without Pusher).
export default async function ExchangeLayout({ children }: { children: ReactNode }) {
  const user = await requireLanding("/exchange");
  const [unreadNotifications, unreadMessages, notifications] = await Promise.all([
    unreadNotificationCount(user.id), unreadThreadCount(user.id), listNotifications(user.id, 8),
  ]);
  return (
    <AppChrome user={user} unreadNotifications={unreadNotifications} unreadMessages={unreadMessages} notifications={notifications}>
      {children}
    </AppChrome>
  );
}
