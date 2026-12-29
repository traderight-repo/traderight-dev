import { Bell } from "lucide-react";
import { requireLanding } from "@/lib/access";
import { listNotifications } from "@/lib/notifications";
import { Card, EmptyState } from "../../ui";
import { MarkAllRead, NotificationList } from "../../ui/notification-list";

export const metadata = { title: "Notifications · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

export default async function NotificationsPage() {
  const user = await requireLanding("/exchange");
  const items = await listNotifications(user.id, 100);
  return (
    <div className="mx-auto max-w-[680px]">
      {items.length ? (
        <Card className="p-2 sm:p-3">
          <div className="flex items-center justify-between pl-2">
            <h1 className="text-2xl font-bold">Notifications</h1>
            {items.some((n) => !n.readAt) && <MarkAllRead />}
          </div>
          <div className="mt-1"><NotificationList items={items} /></div>
        </Card>
      ) : (
        <>
          <h1 className="mb-3 text-2xl font-bold">Notifications</h1>
          <EmptyState icon={<Bell className="size-10" />} title="No notifications yet"
            body="Offers on your requests, accepted offers and new messages will show up here." />
        </>
      )}
    </div>
  );
}
