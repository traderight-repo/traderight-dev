import { requireLanding } from "@/lib/access";
import { SignOut } from "../sign-out";

export const instant = false; // per-request session check; no useful static shell

export default async function AdminPage() {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  await requireLanding("/admin");
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Verification queue</h1>
        <SignOut />
      </div>
      {/* shortcut: placeholder until Task 6 builds the queue */}
      <p className="text-zinc-600 dark:text-zinc-400">The verification queue is coming next.</p>
    </main>
  );
}
