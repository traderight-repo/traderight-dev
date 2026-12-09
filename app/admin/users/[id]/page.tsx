import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, licenceSubmission, user } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { ReviewForm } from "./form";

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
    ["Licence state", member.licenceState], ["Home region", member.homeRegion], ["Status", member.verificationStatus],
    ["Submitted (Perth)", open ? perthTime(open.submittedAt) : "No open submission"],
  ];

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <Link href="/admin" className="text-sm underline">← Queue</Link>
      <h1 className="mt-4 mb-6 text-2xl font-semibold">{member.name}</h1>
      <dl className="mb-8 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
        {fields.map(([k, v]) => (
          <div key={k} className="contents"><dt className="font-medium">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, admin-only stream; next/image would cache it
        <img src={`/admin/users/${id}/licence`} alt={`Licence photo submitted by ${member.name}`} className="mb-8 max-h-[600px] rounded border" />
      ) : (
        <p className="mb-8 text-sm text-zinc-600 dark:text-zinc-400">No licence photo stored (none submitted, or deleted after verification).</p>
      )}
      <ReviewForm userId={id} status={member.verificationStatus} hasOpen={!!open} />
      {history.length > 0 && (
        <>
          <h2 className="mt-10 mb-2 text-lg font-semibold">History</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id}>{perthTime(h.createdAt)} · {h.action}{h.reason && ` — ${h.reason}`}</li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
