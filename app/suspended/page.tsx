import { requireLanding } from "@/lib/access";
import { latestReason } from "@/lib/admin";
import { SignOut } from "../sign-out";
import { NavyShell } from "../ui";

export const instant = false; // per-request session check; no useful static shell

export default async function SuspendedPage() {
  const user = await requireLanding("/suspended");
  const reason = await latestReason(user.id, "suspend");
  return (
    <NavyShell>
      <h1 className="mb-4 text-[28px] leading-tight font-extrabold tracking-[-0.5px]">Account suspended</h1>
      <p className="mb-4 text-[15px] leading-relaxed text-navy-muted">Your TradeExchange account is suspended. Contact the TradeRight team if you think this is a mistake.</p>
      {reason && <p className="mb-8 rounded-card border border-navy-line bg-navy-input p-3 text-sm">Reason: {reason}</p>}
      <SignOut />
    </NavyShell>
  );
}
