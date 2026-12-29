import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { currentUser, landingFor } from "@/lib/access";
import { AuthShell, linkButton } from "./ui/auth-shell";

export const instant = false; // per-request session check; no useful static shell

export default async function Home() {
  const user = await currentUser();
  if (user) redirect(landingFor(user));
  return (
    <AuthShell pitchOnMobile>
      <h1 className="text-[28px] leading-tight font-bold">TradeExchange</h1>
      <p className="mt-2 text-[15px] text-muted">
        A members-only exchange for licensed electricians across Australia. Post what you need, get offers from other sparkies.
      </p>
      <p className="mt-4 flex items-center gap-2 rounded-[var(--radius-control)] bg-ok-tint px-3 py-2 text-sm font-semibold text-ok-strong">
        <ShieldCheck aria-hidden className="size-5 flex-none" /> Licensed electricians only · verified within 48h
      </p>
      <div className="mt-6 flex flex-col gap-3">
        <Link href="/register" className={linkButton.amber}>Create new account</Link>
        <Link href="/sign-in" className={linkButton.secondary}>Sign in</Link>
      </div>
    </AuthShell>
  );
}
