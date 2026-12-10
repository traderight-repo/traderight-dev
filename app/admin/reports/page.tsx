import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { listReports } from "@/lib/moderation";
import { Card } from "../../ui";
import { AdminShell } from "../shell";

export const instant = false; // per-request session check; no useful static shell

export default async function ReportsPage() {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  await requireLanding("/admin");
  const reports = await listReports();

  return (
    <AdminShell>
      <h1 className="mb-6 text-[28px] font-extrabold tracking-[-0.5px]">Reports</h1>
      <Card className="overflow-x-auto bg-white">
      {reports.length === 0 ? (
        <p className="text-muted">No open reports.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="font-mono text-[11px] tracking-[1.5px] text-muted uppercase">
            <tr className="border-b border-line">
              <th className="py-2 pr-3">Type</th>
              <th className="pr-3">Reported</th>
              <th className="pr-3">Reporter</th>
              <th className="pr-3">Reason</th>
              <th>Age</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0">
                <td className="py-3 pr-3 capitalize">{r.targetType}</td>
                <td className="py-3 pr-3">
                  <Link href={`/admin/reports/${r.id}`} className="font-semibold underline">{r.preview ?? "(deleted)"}</Link>
                </td>
                <td className="py-3 pr-3">{r.reporterFirstName}</td>
                <td className="py-3 pr-3 [overflow-wrap:anywhere]">{r.reason}</td>
                <td className="py-3 whitespace-nowrap">{r.ageHours}h</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </Card>
    </AdminShell>
  );
}
