import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, landingFor } from "@/lib/access";

export const instant = false; // per-request session check; no useful static shell

export default async function Home() {
  const user = await currentUser();
  if (user) redirect(landingFor(user));
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16">
      <h1 className="mb-3 text-3xl font-semibold">TradeExchange</h1>
      <p className="mb-8 text-zinc-600 dark:text-zinc-400">
        A members-only exchange for licensed electricians in Perth. Post what you need, get offers from other sparkies.
      </p>
      <div className="flex gap-4">
        <Link href="/register" className="rounded bg-black px-4 py-2 font-medium text-white dark:bg-white dark:text-black">
          Create an account
        </Link>
        <Link href="/sign-in" className="px-4 py-2 underline">Sign in</Link>
      </div>
    </main>
  );
}
