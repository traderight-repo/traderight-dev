import type { ReactNode } from "react";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { unreadThreadCount } from "@/lib/exchange";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { AppChrome } from "../ui";
import { LicenceBanner } from "./licence-banner";
import { PushPrompt } from "./push-prompt";

export const instant = false; // per-request session check; no useful static shell

// Layouts don't re-run on client navigation: pages that need the member still call requireLanding themselves.
// The header badges re-render on router.refresh(), which LiveUpdates calls on a push (or a 30s poll without Pusher).
export default async function ExchangeLayout({ children }: { children: ReactNode }) {
  const user = await requireLanding("/exchange");
  const pending = user.verificationStatus === "pending";
  const [unreadNotifications, unreadMessages, notifications, licence] = await Promise.all([
    unreadNotificationCount(user.id), unreadThreadCount(user.id), listNotifications(user.id, 8),
    pending ? db.select({ id: licenceSubmission.id }).from(licenceSubmission).where(and(eq(licenceSubmission.userId, user.id), isNull(licenceSubmission.outcome))).limit(1) : [],
  ]);
  return (
    <AppChrome user={user} unreadNotifications={unreadNotifications} unreadMessages={unreadMessages} notifications={notifications}>
      {pending && <LicenceBanner uploaded={licence.length > 0} />}
      <PushPrompt />
      {children}
    </AppChrome>
  );
}
