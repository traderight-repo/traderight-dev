"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, MapIcon, MessageCircle, Plus, UserRound } from "lucide-react";
import { CountBadge } from "./count-badge";

// Post, Messages and Profile live in the header's right zone on desktop, so only Discover and Map are centre tabs there.
const TABS = [
  { href: "/exchange", label: "Discover", Icon: Compass },
  { href: "/exchange/map", label: "Map", Icon: MapIcon },
  { href: "/exchange/requests/new", label: "Post", Icon: Plus, mobileOnly: true, post: true },
  { href: "/exchange/messages", label: "Messages", Icon: MessageCircle, mobileOnly: true },
  { href: "/exchange/profile", label: "Profile", Icon: UserRound, mobileOnly: true },
];

function activeTab(pathname: string) {
  if (pathname.startsWith("/exchange/threads")) return "/exchange/messages"; // a chat belongs to Messages
  // most specific match wins; /exchange matches everything, so request detail etc. fall back to Discover
  return TABS.filter((t) => pathname === t.href || pathname.startsWith(t.href + "/")).at(-1)?.href;
}

/** Bottom bar on mobile, centre icon tabs in the header on desktop. `active` is a tab href. */
export function TabLinks({ active, unreadMessages = 0 }: { active?: string; unreadMessages?: number }) {
  return (
    <nav aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card md:static md:flex-1 md:border-0 md:bg-transparent">
      <ul className="mx-auto flex max-w-[1180px] md:justify-center md:gap-1">
        {TABS.map(({ href, label, Icon, mobileOnly, post }) => {
          const current = href === active;
          return (
            <li key={href} className={`flex-1 md:flex-none ${mobileOnly ? "md:hidden" : ""}`}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                title={label}
                className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] text-[11px] font-semibold whitespace-nowrap md:h-14 md:w-[112px] md:p-0 md:hover:bg-surface-hover md:rounded-[var(--radius-control)] ${current ? "text-navy" : "text-muted hover:text-navy"}`}
              >
                {post ? (
                  <span aria-hidden className="-mt-4 flex size-11 items-center justify-center rounded-full bg-amber text-navy shadow-pop">
                    <Icon className="size-6" strokeWidth={2.5} />
                  </span>
                ) : (
                  <span className="relative">
                    <Icon aria-hidden className="size-6" strokeWidth={current ? 2.5 : 2} />
                    {href === "/exchange/messages" && <CountBadge count={unreadMessages} label="unread conversations" />}
                  </span>
                )}
                <span className="md:sr-only">{label}</span>
                {current && <span aria-hidden className="absolute inset-x-1 bottom-0 hidden h-[3px] rounded-t-[3px] bg-amber md:block" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function TabBar({ unreadMessages }: { unreadMessages?: number }) {
  return <TabLinks active={activeTab(usePathname())} unreadMessages={unreadMessages} />;
}
