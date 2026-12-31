import { Ban, BadgeCheck, Bell, CheckCircle2, ClipboardCheck, Handshake, type LucideIcon, MessageCircle, RotateCcw, Tag, XCircle } from "lucide-react";
import { markAllRead, openNotification } from "../exchange/notifications/actions";
import { timeAgo } from "../exchange/notifications/format";
import { CATEGORY, isCategory } from "@/lib/categories";
import { CategoryBadge } from "./category-badge";

const ICONS: Record<string, LucideIcon> = {
  "offer-received": Tag,
  "offer-accepted": Handshake,
  "offer-closed": XCircle,
  "offer-reopened": RotateCcw,
  "exchange-confirm-requested": ClipboardCheck,
  "exchange-completed": CheckCircle2,
  "exchange-cancelled": Ban,
  "new-message": MessageCircle,
  "licence-approved": BadgeCheck,
};

export type NotificationItem = { id: string; kind: string; title: string; href: string; category?: string | null; createdAt: Date; readAt: Date | null };

/**
 * FB-style rows: icon, title, category, relative time, unread tint + dot. Clicking marks it read and opens its link.
 * `compact` (the bell dropdown) shows the category as its icon only.
 */
export function NotificationList({ items, compact = false }: { items: NotificationItem[]; compact?: boolean }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((n) => {
        const Icon = ICONS[n.kind] ?? Bell;
        const unread = !n.readAt;
        const cat = isCategory(n.category) ? CATEGORY[n.category] : null;
        return (
          <li key={n.id}>
            <form action={openNotification}>
              <input type="hidden" name="id" value={n.id} />
              <input type="hidden" name="href" value={n.href} />
              <button className={`flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-navy ${unread ? "bg-amber-tint/50" : ""}`}>
                <span aria-hidden className="flex size-12 flex-none items-center justify-center rounded-full bg-secondary text-navy">
                  <Icon className="size-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug ${unread ? "font-semibold" : ""}`}>{n.title}</span>
                  <span className={`flex items-center gap-2 text-[13px] ${unread ? "font-semibold text-navy" : "text-muted"}`}>
                    {cat && (compact
                      ? <span title={cat.label} className={`inline-flex size-5 items-center justify-center rounded-full ${cat.accent}`}>
                          <cat.Icon aria-hidden className="size-3" /><span className="sr-only">{cat.label}</span>
                        </span>
                      : <CategoryBadge category={n.category} />)}
                    <time dateTime={n.createdAt.toISOString()}>{timeAgo(n.createdAt)}</time>
                  </span>
                </span>
                {unread && <span className="size-3 flex-none rounded-full bg-navy"><span className="sr-only">Unread</span></span>}
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

export function MarkAllRead() {
  return (
    <form action={markAllRead}>
      <button className="min-h-11 rounded-[var(--radius-control)] px-2 text-sm font-semibold text-navy hover:bg-surface-hover">Mark all as read</button>
    </form>
  );
}
