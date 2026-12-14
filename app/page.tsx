import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, landingFor } from "@/lib/access";
import { NavyShell } from "./ui";

export const instant = false; // per-request session check; no useful static shell

export default async function Home() {
  const user = await currentUser();
  if (user) redirect(landingFor(user));
  return (
    <NavyShell>
      <h1 className="mb-3 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">TradeExchange</h1>
      <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">
        A members-only exchange for licensed electricians across Australia. Post what you need, get offers from other sparkies.
      </p>
      <div className="flex items-center gap-4">
        <Link href="/register" className="rounded-card bg-amber px-4 py-3.5 font-extrabold text-navy hover:brightness-95">
          Create an account
        </Link>
        <Link href="/sign-in" className="px-4 py-3.5 font-semibold underline">Sign in</Link>
      </div>
    </NavyShell>
  );
}
