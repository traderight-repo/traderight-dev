import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission } from "@/db/schema";
import { auth } from "@/lib/auth";
import { LicenceForm } from "./form";

export const metadata = { title: "Verify your licence" };

export default function LicencePage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-2 text-2xl font-semibold">Verify your licence</h1>
      <p className="mb-8 text-zinc-600 dark:text-zinc-400">
        TradeExchange is for licensed electricians only. Upload a clear photo of your WA electrical licence.
      </p>
      {/* session is a request-time read, so it streams in behind Suspense (cacheComponents) */}
      <Suspense fallback={<p>Loading…</p>}>
        <Upload />
      </Suspense>
    </main>
  );
}

async function Upload() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    // shortcut: no sign-in page yet (Task 5 adds it); new members arrive here signed in straight from /register
    return <p>Please <Link href="/register" className="underline">create an account</Link> first.</p>;
  }
  const [open] = await db.select({ submittedAt: licenceSubmission.submittedAt }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, session.user.id), isNull(licenceSubmission.outcome)));
  return (
    <>
      {open && (
        <p className="mb-6 rounded bg-zinc-100 p-3 text-sm dark:bg-zinc-900">
          We received your photo on {open.submittedAt.toLocaleDateString("en-AU", { timeZone: "Australia/Perth" })} and it&apos;s awaiting review.
        </p>
      )}
      <LicenceForm hasPhoto={!!open} />
    </>
  );
}
