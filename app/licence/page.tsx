import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { latestReason } from "@/lib/admin";
import { SignOut } from "../sign-out";
import { NavyShell } from "../ui";
import { LicenceForm } from "./form";

export const metadata = { title: "Verify your licence" };
export const instant = false; // per-request session check; no useful static shell

export default async function LicencePage() {
  const user = await requireLanding("/licence");
  const [open] = await db.select({ submittedAt: licenceSubmission.submittedAt }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, user.id), isNull(licenceSubmission.outcome)));
  const declineReason = user.verificationStatus === "declined" ? await latestReason(user.id, "decline") : undefined;
  // a member moved back to pending by the expiry job; "Licence expired on …"
  const expiredNote = user.verificationStatus === "pending" && !open ? await latestReason(user.id, "expire") : null;

  return (
    <NavyShell>
      <div className="mb-3 flex items-center justify-between gap-4">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.5px]">Verify your licence</h1>
        <SignOut />
      </div>
      <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">
        TradeExchange is for licensed electricians only. Upload a clear photo of your WA electrical licence.
      </p>
      {declineReason !== undefined && (
        <p role="alert" className="mb-6 rounded-card border border-red-400/40 bg-red-950/40 p-3 text-sm text-red-200">
          We couldn&apos;t verify your last photo{declineReason ? `: ${declineReason}` : "."} Please upload a clearer photo of your current licence.
        </p>
      )}
      {expiredNote && (
        <p role="alert" className="mb-6 rounded-card border border-amber/50 bg-amber/10 p-3 text-sm">
          {expiredNote}. Upload a photo of your renewed licence and we&apos;ll verify you again within 48 hours.
        </p>
      )}
      {open && (
        <div className="mb-8 rounded-card border border-navy-line bg-navy-deep/60 px-5 py-8 text-center">
          <div aria-hidden className="mx-auto mb-5 size-12 animate-spin rounded-full border-4 border-white/15 border-t-amber" />
          <div className="mb-1 font-mono text-[11px] tracking-[1.5px] text-amber uppercase">Under review</div>
          <div className="mb-2 text-xl font-bold">Verifying credentials…</div>
          <p className="text-sm text-navy-muted">
            We received your photo on {open.submittedAt.toLocaleDateString("en-AU", { timeZone: "Australia/Perth" })} and it&apos;s awaiting review. We aim to verify within 48 hours.
          </p>
        </div>
      )}
      <LicenceForm hasPhoto={!!open} />
    </NavyShell>
  );
}
