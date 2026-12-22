import type { ReactNode } from "react";
import Link from "next/link";
import { openFeedbackCount } from "@/lib/feedback";
import { openReportCount } from "@/lib/moderation";
import { SignOut } from "../sign-out";

const navLink = "font-semibold underline-offset-4 hover:underline";

/** Navy admin bar on paper. Not a layout: each admin page renders it after its own requireLanding gate. */
export async function AdminShell({ children }: { children: ReactNode }) {
  const [reports, feedback] = await Promise.all([openReportCount(), openFeedbackCount()]);
  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span aria-hidden className="flex size-[34px] items-center justify-center rounded-lg bg-amber text-sm font-black tracking-[-0.5px] text-navy">TR</span>
            <span className="leading-none">
              <span className="block text-[15px] font-extrabold tracking-[1px]">TRADERIGHT</span>
              <span className="mt-0.5 block font-mono text-[8px] tracking-[1.5px] text-amber uppercase">TradeRight Admin</span>
            </span>
          </Link>
          <nav aria-label="Admin" className="flex items-center gap-4 text-sm">
            <Link href="/admin" className={navLink}>Queue</Link>
            <Link href="/admin/reports" className={navLink}>
              Reports{reports > 0 && <span className="ml-1 rounded-full bg-amber px-1.5 py-0.5 text-[11px] font-extrabold text-navy"><span className="sr-only">, </span>{reports}<span className="sr-only"> open</span></span>}
            </Link>
            <Link href="/admin/feedback" className={navLink}>
              Feedback{feedback > 0 && <span className="ml-1 rounded-full bg-amber px-1.5 py-0.5 text-[11px] font-extrabold text-navy"><span className="sr-only">, </span>{feedback}<span className="sr-only"> open</span></span>}
            </Link>
            <Link href="/admin/invites" className={navLink}>Invites</Link>
            <Link href="/admin/metrics" className={navLink}>Metrics</Link>
            <Link href="/docs" className={navLink}>Docs</Link>
          </nav>
          <SignOut />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl animate-fade-in px-5 py-8">{children}</main>
    </>
  );
}
