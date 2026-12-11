import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, licenceSubmission, user } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { Card } from "../../../ui";
import { AdminShell } from "../../shell";
import { ExpiryForm, ReviewForm } from "./form";

export const instant = false; // per-request session check; no useful static shell

export default async function MemberPage({ params }: PageProps<"/admin/users/[id]">) {
  // admins land on /admin, so this is the admin-only gate
  await requireLanding("/admin");
  const { id } = await params;
  const [member] = await db.select().from(user).where(eq(user.id, id));
  if (!member) notFound();
  const [open] = await db.select({ submittedAt: licenceSubmission.submittedAt }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, id), isNull(licenceSubmission.outcome)));
  const [photo] = await db.select({ id: licenceSubmission.id }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, id), isNotNull(licenceSubmission.storageKey))).limit(1);
  const history = await db.select().from(adminAuditLog).where(eq(adminAuditLog.targetUserId, id))
    .orderBy(desc(adminAuditLog.createdAt)).limit(20);

  const fields: [string, string | null][] = [
    ["Email", member.email], ["Phone", member.phone], ["Licence number", member.licenceNumber],
    ["Licence state", member.licenceState], ["Licence expires", member.licenceExpiresAt ?? "Not recorded"],
    ["Home region", member.homeRegion], ["Status", member.verificationStatus],
    ["Submitted (Perth)", open ? perthTime(open.submittedAt) : "No open submission"],
  ];

  return (
    <AdminShell>
      <Link href="/admin" className="text-sm font-semibold underline">← Queue</Link>
      <h1 className="mt-4 mb-6 text-[28px] font-extrabold tracking-[-0.5px]">{member.name}</h1>
      <Card className="mb-6 bg-white">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
        {fields.map(([k, v]) => (
          <div key={k} className="contents"><dt className="font-mono text-[11px] tracking-[1.5px] text-muted uppercase">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd></div>
        ))}
      </dl>
      </Card>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, admin-only stream; next/image would cache it
        <img src={`/admin/users/${id}/licence`} alt={`Licence photo submitted by ${member.name}`} className="mb-6 max-h-[600px] rounded-card border border-line" />
      ) : (
        <p className="mb-6 text-sm text-muted">No licence photo stored (none submitted, or deleted after verification).</p>
      )}
      <Card className="bg-white">
        <ReviewForm userId={id} status={member.verificationStatus} hasOpen={!!open} />
      </Card>
      {member.verificationStatus === "verified" && (
        <Card className="mt-6 bg-white">
          <ExpiryForm userId={id} current={member.licenceExpiresAt} />
        </Card>
      )}
      {history.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-lg font-extrabold">History</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id}>{perthTime(h.createdAt)} · {h.action}{h.adminId === "system" && " (automatic)"}{h.reason && ` — ${h.reason}`}</li>
            ))}
          </ul>
        </>
      )}
    </AdminShell>
  );
}
