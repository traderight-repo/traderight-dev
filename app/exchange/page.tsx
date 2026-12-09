import { requireLanding } from "@/lib/access";
import { SignOut } from "../sign-out";

export const instant = false; // per-request session check; no useful static shell

export default async function ExchangePage() {
  const user = await requireLanding("/exchange");
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">TradeExchange</h1>
        <SignOut />
      </div>
      <p>Welcome, {user.name}. Your licence is verified.</p>
      {/* shortcut: placeholder until Milestone 2 (requests and offers) */}
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">Posting requests and offers is coming soon.</p>
    </main>
  );
}
