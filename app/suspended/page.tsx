import { requireLanding } from "@/lib/access";
import { latestReason } from "@/lib/admin";
import { SignOut } from "../sign-out";
import { AuthShell } from "../ui/auth-shell";

export const instant = false; // per-request session check; no useful static shell

export default async function SuspendedPage() {
  const user = await requireLanding("/suspended");
  const reason = await latestReason(user.id, "suspend");
  return (
    <AuthShell>
      <h1 className="text-xl font-bold">Account suspended</h1>
      <p className="mt-1 mb-4 text-[15px] text-muted">Your TradeExchange account is suspended. Contact the TradeRight team if you think this is a mistake.</p>
      {reason && <p className="mb-4 rounded-[var(--radius-control)] bg-paper p-3 text-sm">Reason: {reason}</p>}
      <SignOut />
    </AuthShell>
  );
}
