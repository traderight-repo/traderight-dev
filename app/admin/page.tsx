import Link from "next/link";
import { and, asc, eq, ilike, isNull, notLike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission, user } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { Button, Card } from "../ui";
import { AdminShell } from "./shell";

export const instant = false; // per-request session check; no useful static shell

const SLA_HOURS = 48;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  await requireLanding("/admin");
  const q = String((await searchParams).q ?? "").trim();
  const queue = await db
    .select({
      id: user.id, name: user.name, licenceNumber: user.licenceNumber, licenceState: user.licenceState, homeRegion: user.homeRegion, submittedAt: licenceSubmission.submittedAt,
      // timestamps are stored as UTC wall time (no tz), so compare against UTC now
      hours: sql<number>`floor(extract(epoch from (now() at time zone 'utc') - ${licenceSubmission.submittedAt}) / 3600)::int`,
    })
    .from(licenceSubmission)
    .innerJoin(user, eq(user.id, licenceSubmission.userId))
    .where(and(isNull(licenceSubmission.outcome), eq(user.verificationStatus, "pending")))
    .orderBy(asc(licenceSubmission.submittedAt));
  const [{ noExpiry }] = await db.select({ noExpiry: sql`count(*)`.mapWith(Number) }).from(user)
    .where(and(eq(user.verificationStatus, "verified"), isNull(user.licenceExpiresAt), notLike(user.email, "%@traderight.test")));
  // lookup reaches members outside the queue (e.g. verified ones to suspend, suspended ones to restore)
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`; // % and _ are literal in a search; \ is Postgres' default LIKE escape
  const found = q
    ? await db.select({ id: user.id, name: user.name, email: user.email, status: user.verificationStatus }).from(user)
        .where(or(ilike(user.email, like), ilike(user.name, like), eq(user.licenceNumber, q.toUpperCase())))
        .limit(20)
    : [];

  return (
    <AdminShell>
      <h1 className="mb-6 text-[28px] font-extrabold tracking-[-0.5px]">Verification queue</h1>
      {noExpiry > 0 && (
        <p role="status" className="mb-4 rounded-card border border-amber bg-amber/15 p-3 text-sm">
          {noExpiry} verified member{noExpiry === 1 ? " has" : "s have"} no licence expiry recorded, so expiry can&apos;t be checked for them.
          Find each member below and set it on their page.
        </p>
      )}
      <Card className="overflow-x-auto bg-white">
      {queue.length === 0 ? (
        <p className="text-muted">No licences are waiting for review.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="font-mono text-[11px] tracking-[1.5px] text-muted uppercase">
            <tr className="border-b border-line">
              <th className="py-2">Name</th>
              <th>Licence number</th>
              <th>Home state</th>
              <th>Submitted (Perth)</th>
              <th>Waiting</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((m) => {
              const late = m.hours >= SLA_HOURS;
              return (
                <tr key={m.id} className="border-b border-line last:border-0">
                  <td className="py-3">
                    <Link href={`/admin/users/${m.id}`} className="font-semibold underline">{m.name}</Link>
                  </td>
                  <td className="font-mono">{m.licenceNumber} ({m.licenceState})</td>
                  <td>{m.homeRegion}</td>
                  <td>{perthTime(m.submittedAt)}</td>
                  <td className={late ? "font-semibold text-red-700" : undefined}>
                    {m.hours}h{late && " — over 48h"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      </Card>

      <h2 className="mt-10 mb-3 text-lg font-extrabold">Find a member</h2>
      <form className="flex gap-2">
        <label htmlFor="q" className="sr-only">Name, email or licence number</label>
        <input id="q" name="q" defaultValue={q} placeholder="Name, email or licence number" className="field-input flex-1" />
        <Button>Search</Button>
      </form>
      {q && (
        <Card className="mt-4 bg-white">
        <ul className="space-y-1 text-sm">
          {found.length === 0 && <li>No members match.</li>}
          {found.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/users/${m.id}`} className="underline">{m.name}</Link> · {m.email} · {m.status}
            </li>
          ))}
        </ul>
        </Card>
      )}
    </AdminShell>
  );
}
