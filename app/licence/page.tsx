import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { latestReason } from "@/lib/admin";
import { SignOut } from "../sign-out";
import { LicenceForm } from "./form";

export const metadata = { title: "Verify your licence" };
export const instant = false; // per-request session check; no useful static shell

export default async function LicencePage() {
  const user = await requireLanding("/licence");
  const [open] = await db.select({ submittedAt: licenceSubmission.submittedAt }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, user.id), isNull(licenceSubmission.outcome)));
  const declineReason = user.verificationStatus === "declined" ? await latestReason(user.id, "decline") : undefined;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <div className="mb-2 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Verify your licence</h1>
        <SignOut />
      </div>
      <p className="mb-8 text-zinc-600 dark:text-zinc-400">
        TradeExchange is for licensed electricians only. Upload a clear photo of your WA electrical licence.
      </p>
      {declineReason !== undefined && (
        <p role="alert" className="mb-6 rounded bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          We couldn&apos;t verify your last photo{declineReason ? `: ${declineReason}` : "."} Please upload a clearer photo of your current licence.
        </p>
      )}
      {open && (
        <p className="mb-6 rounded bg-zinc-100 p-3 text-sm dark:bg-zinc-900">
          We received your photo on {open.submittedAt.toLocaleDateString("en-AU", { timeZone: "Australia/Perth" })} and it&apos;s awaiting review.
        </p>
      )}
      <LicenceForm hasPhoto={!!open} />
    </main>
  );
}
