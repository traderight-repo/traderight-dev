import Link from "next/link";
import { AuthShell, linkButton } from "./ui/auth-shell";

export const metadata = { title: "Page not found · TradeExchange" };

export default function NotFound() {
  return (
    <AuthShell>
      <h1 className="text-xl font-bold">Page not found</h1>
      <p className="mt-1 mb-5 text-[15px] text-muted">This page doesn&apos;t exist or has been removed.</p>
      <Link href="/exchange" className={linkButton.primary}>Go to TradeExchange</Link>
    </AuthShell>
  );
}
