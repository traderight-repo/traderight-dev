"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/exchange", label: "Discover", icon: "⌕" },
  { href: "/exchange/map", label: "Map", icon: "◎" },
  { href: "/exchange/requests/new", label: "Post", icon: "+" },
  { href: "/exchange/messages", label: "Messages", icon: "✉" },
  { href: "/exchange/profile", label: "Profile", icon: "☺" },
];

function activeTab(pathname: string) {
  if (pathname.startsWith("/exchange/threads")) return "/exchange/messages"; // a chat belongs to Messages
  // most specific match wins; /exchange matches everything, so request detail etc. fall back to Discover
  return TABS.filter((t) => pathname === t.href || pathname.startsWith(t.href + "/")).at(-1)?.href;
}

/** Bottom bar on mobile, top tabs (inside the navy header) on desktop. `active` is a tab href. */
export function TabLinks({ active }: { active?: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-navy md:static md:border-0"
    >
      <ul className="mx-auto flex max-w-[1180px] md:gap-0.5 md:px-5">
        {TABS.map((t) => {
          const current = t.href === active;
          return (
            <li key={t.href} className="flex-1 md:flex-none">
              <Link
                href={t.href}
                aria-current={current ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-[11px] font-semibold whitespace-nowrap md:px-4 md:py-3 md:text-sm ${current ? "text-amber md:text-white" : "text-[#cdd4e4] hover:text-white"}`}
              >
                <span aria-hidden className="text-lg leading-none md:hidden">{t.icon}</span>
                {t.label}
                {current && <span aria-hidden className="absolute inset-x-2 bottom-0 hidden h-[3px] rounded-t-[3px] bg-amber md:block" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function TabBar() {
  return <TabLinks active={activeTab(usePathname())} />;
}
