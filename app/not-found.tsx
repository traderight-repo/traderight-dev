import Link from "next/link";
import { NavyShell } from "./ui";

export const metadata = { title: "Page not found · TradeExchange" };

export default function NotFound() {
  return (
    <NavyShell>
      <h1 className="mb-4 text-[28px] leading-tight font-extrabold tracking-[-0.5px]">Page not found</h1>
      <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">This page doesn&apos;t exist or has been removed.</p>
      <Link href="/exchange" className="inline-flex min-h-12 items-center rounded-card bg-amber px-5 font-extrabold text-navy hover:brightness-95">
        Go to TradeExchange
      </Link>
    </NavyShell>
  );
}
