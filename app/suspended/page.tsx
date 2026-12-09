import { requireLanding } from "@/lib/access";
import { latestReason } from "@/lib/admin";
import { SignOut } from "../sign-out";

export const instant = false; // per-request session check; no useful static shell

export default async function SuspendedPage() {
  const user = await requireLanding("/suspended");
  const reason = await latestReason(user.id, "suspend");
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-4 text-2xl font-semibold">Account suspended</h1>
      <p className="mb-4">Your TradeExchange account is suspended. Contact the TradeRight team if you think this is a mistake.</p>
      {reason && <p className="mb-8 rounded bg-zinc-100 p-3 text-sm dark:bg-zinc-900">Reason: {reason}</p>}
      <SignOut />
    </main>
  );
}
