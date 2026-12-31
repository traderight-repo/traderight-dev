import { type ComponentProps, type ReactNode, Suspense } from "react";
import Link from "next/link";
import { BadgeCheck, Bell, FileText, LogOut, MapPin, MessageCircle, MessageSquareWarning, Plus, Shield } from "lucide-react";
import { SignOut } from "../sign-out";
import { TabBar, TabLinks } from "./tabs";
import { FeedbackLink } from "./feedback-link";
import { CountBadge } from "./count-badge";
import { LiveUpdates } from "./live-updates";
import { avatarSrc } from "@/lib/photos";
import { Menu } from "./menu";
import { PushToggle } from "./push-toggle";
import { MarkAllRead, type NotificationItem, NotificationList } from "./notification-list";

export { Toast } from "./toast";
export { CategoryBadge } from "./category-badge";

export function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="flex size-11 items-center justify-center rounded-card bg-amber text-lg font-black tracking-[-1px] text-navy">TR</div>
      <div>
        <div className="text-[17px] font-extrabold tracking-[1px]">TRADERIGHT</div>
        <div className="font-mono text-[10px] tracking-[2px] text-amber uppercase">The Toolbox In Your Pocket</div>
      </div>
    </div>
  );
}

/** Full-page navy frame for onboarding and status pages (register, sign-in, licence, suspended). */
export function NavyShell({ children }: { children: ReactNode }) {
  return (
    <div className="navy flex flex-1 flex-col bg-navy bg-stripes text-white">
      <main className="mx-auto w-full max-w-md animate-fade-in px-5 py-10">
        <BrandMark />
        <div className="mt-10">{children}</div>
      </main>
    </div>
  );
}

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-card bg-card p-5 shadow-card ${className}`} {...props} />;
}

const buttonVariants = {
  primary: "bg-navy text-white hover:bg-navy-deep",
  secondary: "bg-secondary text-navy hover:brightness-95",
  amber: "bg-amber text-navy hover:brightness-95",
  ghost: "bg-transparent text-current hover:bg-surface-hover",
  danger: "bg-danger text-white hover:brightness-110",
};

/** 44px tall on touch-sized screens, 40px from md up. Amber is reserved for the single "Post" CTA. */
export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: keyof typeof buttonVariants }) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:opacity-50 md:min-h-10 ${buttonVariants[variant]} ${className}`}
      {...props}
    />
  );
}

// each passes ≥4.5:1 with white text
const avatarColours = ["bg-navy", "bg-teal-700", "bg-violet-700", "bg-orange-800", "bg-emerald-800"];

/** Circle photo, or initials on a colour picked from the name. Decorative: the name is shown beside it. */
export function Avatar({ name, src, size = 40, className = "" }: { name: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: size * 0.4 };
  // eslint-disable-next-line @next/next/no-img-element -- tiny avatar; next/image would need remotePatterns for upload hosts
  if (src) return <img src={src} alt="" aria-hidden style={style} className={`flex-none rounded-full object-cover ${className}`} />;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return (
    <span aria-hidden style={style}
      className={`inline-flex flex-none items-center justify-center rounded-full font-semibold text-white ${avatarColours[Math.abs(hash) % avatarColours.length]} ${className}`}>
      {initials}
    </span>
  );
}

const chipTone = {
  open: "bg-navy text-white",
  progress: "bg-amber-tint text-navy",
  done: "bg-ok-tint text-ok-strong",
  over: "bg-secondary text-muted",
};
const statusChips: Record<"request" | "offer" | "thread", Record<string, [string, keyof typeof chipTone]>> = {
  request: { open: ["Open", "open"], accepted: ["Offer accepted", "progress"], completed: ["Completed", "done"], cancelled: ["Didn't go ahead", "over"] },
  offer: { pending: ["Waiting for buyer", "progress"], accepted: ["Accepted", "done"], closed: ["Closed", "over"], completed: ["Completed", "done"], cancelled: ["Didn't go ahead", "over"] },
  thread: { pending: ["Pending", "progress"], closed: ["Closed", "over"], accepted: ["In progress", "progress"], completed: ["Completed", "done"], cancelled: ["Didn't go ahead", "over"] },
};

/** The one place a request/offer/thread status enum becomes words. */
export function StatusChip({ status, kind = "request" }: { status: string; kind?: "request" | "offer" | "thread" }) {
  const [label, tone] = statusChips[kind][status] ?? [status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " "), "over"];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${chipTone[tone]}`}>{label}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-[var(--radius-control)] bg-secondary ${className}`} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      {icon && <div aria-hidden className="text-muted">{icon}</div>}
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {body && <p className="max-w-sm text-[15px] text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}

/** Label + control + error line. The control keeps its own id/aria; give it className="field-input". */
export function Field({ id, label, error, children }: { id: string; label: ReactNode; error?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="field-label">{label}</label>
      {children}
      <p id={`${id}-error`} className="field-error" aria-live="polite">{error}</p>
    </div>
  );
}

export function VerifiedBadge() {
  return (
    <span title="Verified" className="inline-flex align-middle">
      <BadgeCheck aria-hidden className="size-4 fill-navy text-white" />
      <span className="sr-only">Verified</span>
    </span>
  );
}

/** Grey pill for members whose licence hasn't been checked yet. */
export function UnverifiedBadge() {
  return (
    <span title="Licence not yet checked" aria-label="Unverified: licence not yet checked"
      className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 align-middle text-xs font-medium text-muted">
      Unverified
    </span>
  );
}

/** Verified tick, Unverified pill for pending members, nothing for anyone else. */
export function MemberBadge({ status }: { status?: string | null }) {
  return status === "verified" ? <VerifiedBadge /> : status === "pending" ? <UnverifiedBadge /> : null;
}

const footerLink = "inline-flex min-h-11 items-center hover:underline underline-offset-2"; // 44px tap target
const iconButton = "relative flex size-11 items-center justify-center rounded-full bg-secondary text-navy hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy";
const menuRow = "flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-2 text-left text-[15px] font-medium hover:bg-surface-hover";
const menuIcon = "flex size-9 flex-none items-center justify-center rounded-full bg-secondary [&>svg]:size-5";
const popPanel = "fixed inset-x-2 top-14 z-50 max-h-[calc(100dvh-4.5rem)] overflow-y-auto rounded-card bg-card p-2 text-navy shadow-pop md:absolute md:inset-x-auto md:top-full md:right-0 md:mt-1.5";

type ChromeUser = { id: string; name: string; image?: string | null; homeSuburb?: string | null };

/**
 * Signed-in member app frame: white header (logo, centre tabs, Post/Messages/Bell/account) and a mobile bottom bar.
 * Counts and the bell list are rendered by the layout; LiveUpdates refreshes them on a push (or poll).
 */
export function AppChrome({ user, unreadNotifications, unreadMessages, notifications, children }: {
  user: ChromeUser; unreadNotifications: number; unreadMessages: number; notifications: NotificationItem[]; children: ReactNode;
}) {
  return (
    <>
      <LiveUpdates userId={user.id} />
      <header className="sticky top-0 z-40 bg-card text-navy shadow-card">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-2 px-3 md:px-5">
          <Link href="/exchange" className="flex min-h-11 flex-none items-center gap-2.5 md:w-[260px]">
            <span aria-hidden className="flex size-10 items-center justify-center rounded-lg bg-amber text-[15px] font-black tracking-[-0.5px] text-navy">TR</span>
            <span className="leading-none">
              <span className="block text-[15px] font-extrabold tracking-[1px]">TRADERIGHT</span>
              <span className="mt-0.5 block font-mono text-[9px] tracking-[1.5px] whitespace-nowrap text-muted uppercase">TradeExchange · Beta</span>
            </span>
          </Link>
          {/* usePathname suspends on routes with unknown dynamic params (e.g. /exchange/requests/[id]) */}
          <Suspense fallback={<TabLinks unreadMessages={unreadMessages} />}>
            <TabBar unreadMessages={unreadMessages} />
          </Suspense>
          <div className="ml-auto flex flex-none items-center justify-end gap-2 md:ml-0 md:w-[260px]">
            <Link href="/exchange/requests/new"
              className="hidden min-h-10 items-center gap-1.5 rounded-[var(--radius-control)] bg-amber px-3.5 font-semibold text-navy hover:brightness-95 md:inline-flex">
              <Plus aria-hidden className="size-5" strokeWidth={2.5} /> Post
            </Link>
            <Link href="/exchange/messages" className={`${iconButton} max-md:hidden`}>
              <MessageCircle aria-hidden className="size-5" />
              <span className="sr-only">Messages</span>
              <CountBadge count={unreadMessages} label="unread conversations" />
            </Link>
            <Menu
              triggerClassName={iconButton}
              trigger={<><Bell aria-hidden className="size-5" /><span className="sr-only">Notifications</span>
                <CountBadge count={unreadNotifications} label="unread notifications" /></>}
              panelClassName={`${popPanel} md:w-[360px]`}
            >
              <div className="flex items-center justify-between pl-2">
                <h2 className="text-xl font-bold">Notifications</h2>
                {unreadNotifications > 0 && <MarkAllRead />}
              </div>
              {notifications.length
                ? <NotificationList items={notifications} compact />
                : <p className="px-2 py-8 text-center text-muted">No notifications yet.</p>}
              <Link href="/exchange/notifications" className="mt-1 flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-secondary font-semibold hover:brightness-95">
                See all
              </Link>
            </Menu>
            <Menu
              triggerClassName="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
              trigger={<><Avatar name={user.name} src={avatarSrc(user.id, user.image)} size={44} /><span className="sr-only">Account menu</span></>}
              panelClassName={`${popPanel} md:w-[320px]`}
            >
              <Link href="/exchange/profile" className="flex items-center gap-3 rounded-[var(--radius-control)] p-2 shadow-card hover:bg-surface-hover">
                <Avatar name={user.name} src={avatarSrc(user.id, user.image)} size={40} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{user.name}</span>
                  <span className="block text-sm text-muted">View profile</span>
                </span>
              </Link>
              <ul className="mt-2 flex flex-col">
                <li>
                  <Link href="/exchange/profile#homeSuburb" className={menuRow}>
                    <span aria-hidden className={menuIcon}><MapPin /></span>
                    <span className="min-w-0">
                      <span className="block">Home suburb</span>
                      <span className="block truncate text-sm font-normal text-muted">{user.homeSuburb ?? "Not set"}</span>
                    </span>
                  </Link>
                </li>
                <li>
                  {/* usePathname suspends on routes with unknown dynamic params, as with the tab bar */}
                  <Suspense fallback={<Link href="/exchange/feedback" className={menuRow}><span aria-hidden className={menuIcon}><MessageSquareWarning /></span>Send feedback</Link>}>
                    <FeedbackLink className={menuRow}><span aria-hidden className={menuIcon}><MessageSquareWarning /></span>Send feedback</FeedbackLink>
                  </Suspense>
                </li>
                <li><PushToggle className={menuRow} icon={<span aria-hidden className={menuIcon}><Bell /></span>} /></li>
                <li><Link href="/terms" className={menuRow}><span aria-hidden className={menuIcon}><FileText /></span>Terms</Link></li>
                <li><Link href="/privacy" className={menuRow}><span aria-hidden className={menuIcon}><Shield /></span>Privacy</Link></li>
                <li><SignOut className={menuRow}><span aria-hidden className={menuIcon}><LogOut /></span>Sign out</SignOut></li>
              </ul>
            </Menu>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1180px] flex-1 animate-fade-in px-5 pt-6 pb-24 md:pb-10">
        {children}
        <footer className="mt-12 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <Suspense fallback={<Link href="/exchange/feedback" className={footerLink}>Send feedback</Link>}>
            <FeedbackLink className={footerLink} />
          </Suspense>
          <span aria-hidden>·</span>
          <Link href="/terms" className={footerLink}>Terms</Link>
          <span aria-hidden>·</span>
          <Link href="/privacy" className={footerLink}>Privacy</Link>
        </footer>
      </main>
    </>
  );
}
