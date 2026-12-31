import type { ReactNode } from "react";
import { and, eq, isNull } from "drizzle-orm";
import { BadgeCheck, Check, CircleCheck, Clock } from "lucide-react";
import { db } from "@/db";
import { licenceSubmission } from "@/db/schema";
import { requireMember } from "@/lib/access";
import { latestReason } from "@/lib/admin";
import { SignOut } from "../sign-out";
import { AuthShell } from "../ui/auth-shell";
import { BackCountdown } from "./back-countdown";
import { LicenceForm } from "./form";

export const metadata = { title: "Verify your licence" };
export const instant = false; // per-request session check; no useful static shell

export default async function LicencePage({ searchParams }: PageProps<"/licence">) {
  const user = await requireMember(["pending", "declined"]);
  const [open] = await db.select({ submittedAt: licenceSubmission.submittedAt }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, user.id), isNull(licenceSubmission.outcome)));
  const declineReason = user.verificationStatus === "declined" ? await latestReason(user.id, "decline") : undefined;
  // a member moved back to pending by the expiry job; "Licence expired on …"
  const expiredNote = user.verificationStatus === "pending" && !open ? await latestReason(user.id, "expire") : null;

  return (
    <AuthShell>
      <div className="mb-2 flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold">Verify your licence</h1>
        <SignOut />
      </div>
      {!open && (
        <p className="mb-5 text-[15px] text-muted">
          TradeExchange is for licensed electricians only. Upload a clear photo of your electrical licence.
        </p>
      )}
      {declineReason !== undefined && (
        <p role="alert" className="mb-5 rounded-[var(--radius-control)] border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          We couldn&apos;t verify your last photo{declineReason ? `: ${declineReason}` : "."} Please upload a clearer photo of your current licence.
        </p>
      )}
      {expiredNote && (
        <p role="alert" className="mb-5 rounded-[var(--radius-control)] bg-amber-tint p-3 text-sm">
          {expiredNote}. Upload a photo of your renewed licence and we&apos;ll verify you again within 48 hours.
        </p>
      )}
      {open ? (
        <>
        <div role="status" className="mb-6 flex gap-3 rounded-[var(--radius-control)] bg-ok-tint p-4">
          <CircleCheck aria-hidden className="size-6 flex-none text-ok-strong" />
          <div>
            <p className="font-semibold text-ok-strong">Licence received</p>
            <p className="font-semibold">Your account is under review</p>
            <p className="text-sm text-muted">We&apos;ll email you when it&apos;s approved — usually within 48 hours.</p>
          </div>
        </div>
        <BackCountdown to="/exchange" seconds={5} auto={(await searchParams).uploaded === "1"} />
        <ol aria-label="Verification progress" className="flex flex-col">
          <Step icon={<Check className="size-4" />} tone="bg-ok text-white" title="Submitted">
            {open.submittedAt.toLocaleDateString("en-AU", { timeZone: "Australia/Perth" })}
          </Step>
          <Step icon={<Clock className="size-4" />} tone="bg-amber text-navy" title="In review" current>
            Our team is checking your photo, usually within 48 hours.
          </Step>
          <Step icon={<BadgeCheck className="size-4" />} tone="bg-secondary text-muted" title="Verified" last>
            You get a Verified badge next to your name.
          </Step>
        </ol>
        </>
      ) : (
        // no open submission: first upload, or a declined/expired photo that needs replacing
        <LicenceForm />
      )}
    </AuthShell>
  );
}

function Step({ icon, tone, title, current, last, children }: {
  icon: ReactNode; tone: string; title: string; current?: boolean; last?: boolean; children: ReactNode;
}) {
  return (
    <li aria-current={current ? "step" : undefined} className="flex gap-3">
      <div className="flex flex-col items-center">
        <span aria-hidden className={`flex size-7 flex-none items-center justify-center rounded-full ${tone}`}>{icon}</span>
        {!last && <span aria-hidden className="w-0.5 flex-1 bg-line" />}
      </div>
      <div className={last ? "" : "pb-4"}>
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted">{children}</p>
      </div>
    </li>
  );
}
