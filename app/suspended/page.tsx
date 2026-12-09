import { requireLanding } from "@/lib/access";
import { SignOut } from "../sign-out";

export const instant = false; // per-request session check; no useful static shell

export default async function SuspendedPage() {
  await requireLanding("/suspended");
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-4 text-2xl font-semibold">Account suspended</h1>
      {/* shortcut: generic notice; Task 6 stores the suspension reason and can show it here */}
      <p className="mb-8">Your TradeExchange account is suspended. Contact the TradeRight team if you think this is a mistake.</p>
      <SignOut />
    </main>
  );
}
