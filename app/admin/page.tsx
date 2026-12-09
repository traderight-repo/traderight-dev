import Link from "next/link";
import { and, asc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { licenceSubmission, user } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { SignOut } from "../sign-out";

export const instant = false; // per-request session check; no useful static shell

const SLA_HOURS = 48;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  await requireLanding("/admin");
  const q = String((await searchParams).q ?? "").trim();
  const queue = await db
    .select({
      id: user.id, name: user.name, licenceNumber: user.licenceNumber, homeRegion: user.homeRegion, submittedAt: licenceSubmission.submittedAt,
      // timestamps are stored as UTC wall time (no tz), so compare against UTC now
      hours: sql<number>`floor(extract(epoch from (now() at time zone 'utc') - ${licenceSubmission.submittedAt}) / 3600)::int`,
    })
    .from(licenceSubmission)
    .innerJoin(user, eq(user.id, licenceSubmission.userId))
    .where(and(isNull(licenceSubmission.outcome), eq(user.verificationStatus, "pending")))
    .orderBy(asc(licenceSubmission.submittedAt));
  // lookup reaches members outside the queue (e.g. verified ones to suspend, suspended ones to restore)
  const found = q
    ? await db.select({ id: user.id, name: user.name, email: user.email, status: user.verificationStatus }).from(user)
        .where(or(ilike(user.email, `%${q}%`), ilike(user.name, `%${q}%`), eq(user.licenceNumber, q.toUpperCase())))
        .limit(20)
    : [];

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Verification queue</h1>
        <SignOut />
      </div>
      {queue.length === 0 ? (
        <p className="text-zinc-600 dark:text-zinc-400">No licences are waiting for review.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2">Name</th>
              <th>Licence number</th>
              <th>Region</th>
              <th>Submitted (Perth)</th>
              <th>Waiting</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((m) => {
              const late = m.hours >= SLA_HOURS;
              return (
                <tr key={m.id} className="border-b">
                  <td className="py-2">
                    <Link href={`/admin/users/${m.id}`} className="underline">{m.name}</Link>
                  </td>
                  <td>{m.licenceNumber}</td>
                  <td>{m.homeRegion}</td>
                  <td>{perthTime(m.submittedAt)}</td>
                  <td className={late ? "font-semibold text-red-700 dark:text-red-400" : undefined}>
                    {m.hours}h{late && " — over 48h"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 className="mt-12 mb-3 text-lg font-semibold">Find a member</h2>
      <form className="flex gap-2">
        <label htmlFor="q" className="sr-only">Name, email or licence number</label>
        <input id="q" name="q" defaultValue={q} placeholder="Name, email or licence number" className="flex-1 rounded border px-3 py-2" />
        <button className="rounded bg-black px-4 py-2 font-medium text-white dark:bg-white dark:text-black">Search</button>
      </form>
      {q && (
        <ul className="mt-4 space-y-1 text-sm">
          {found.length === 0 && <li>No members match.</li>}
          {found.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/users/${m.id}`} className="underline">{m.name}</Link> · {m.email} · {m.status}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
