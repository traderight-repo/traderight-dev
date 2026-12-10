import type { ReactNode } from "react";
import Link from "next/link";
import { SignOut } from "../sign-out";

/** Navy admin bar on paper. Not a layout: each admin page renders it after its own requireLanding gate. */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span aria-hidden className="flex size-[34px] items-center justify-center rounded-lg bg-amber text-sm font-black tracking-[-0.5px] text-navy">TR</span>
            <span className="leading-none">
              <span className="block text-[15px] font-extrabold tracking-[1px]">TRADERIGHT</span>
              <span className="mt-0.5 block font-mono text-[8px] tracking-[1.5px] text-amber uppercase">TradeRight Admin</span>
            </span>
          </Link>
          <SignOut />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl animate-fade-in px-5 py-8">{children}</main>
    </>
  );
}
