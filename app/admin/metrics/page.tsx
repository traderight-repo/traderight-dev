import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { pilotMetrics, type MetricsRange } from "@/lib/metrics";
import { Card } from "../../ui";
import { AdminShell } from "../shell";

export const instant = false; // per-request session check; no useful static shell

const RANGES: [MetricsRange, string][] = [["7d", "Last 7 days"], ["30d", "Last 30 days"], ["all", "All time"]];

const show = (v: number | null, unit = "") => (v == null ? "—" : `${v}${unit}`);
const hours = (v: number | null) => show(v == null ? null : Math.round(v * 10) / 10, "h");

export default async function MetricsPage({ searchParams }: PageProps<"/admin/metrics">) {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  const admin = await requireLanding("/admin");
  const asked = (await searchParams).range;
  const range = RANGES.find(([r]) => r === asked)?.[0] ?? "7d";
  const m = await pilotMetrics(admin.id, range);
  if (!m) return null; // unreachable: requireLanding already admitted only admins

  const stats: [string, string, string?][] = [
    ["Requests posted", show(m.requestsPosted)],
    ["Requests receiving ≥1 offer", show(m.pctWithOffer, "%")],
    ["Median time to first offer", hours(m.medianHoursToFirstOffer)],
    ["Exchanges accepted", show(m.accepted)],
    ["Exchanges completed", show(m.completed), `${m.cancelled} didn't go ahead`],
    ["Accepted offers mutually confirmed complete", show(m.pctCompleted, "%")],
    ["Repeat participation (members with ≥2 exchanges)", show(m.repeatMembers)],
    ["Registrations", show(m.registrations)],
    ["Verified members in Perth (now)", show(m.verifiedMembers)],
    ["Time from registration to verification (median)", hours(m.medianHoursToVerify)],
    ["Time from registration to verification (90th percentile)", hours(m.p90HoursToVerify)],
    ["Verified after more than 48 hours", show(m.verifiedOver48h)],
    ["Open reports (now)", show(m.openReports)],
  ];

  return (
    <AdminShell>
      <h1 className="mb-4 text-[28px] font-extrabold tracking-[-0.5px]">Pilot metrics</h1>
      <nav aria-label="Range" className="mb-2 flex flex-wrap gap-2 text-sm">
        {RANGES.map(([r, label]) => (
          <Link key={r} href={`/admin/metrics?range=${r}`} aria-current={r === range ? "page" : undefined}
            className={`rounded-card border border-line px-3 py-2 font-semibold ${r === range ? "bg-navy text-white" : "bg-white"}`}>
            {label}
          </Link>
        ))}
      </nav>
      <p className="mb-6 text-xs text-muted">Requests and registrations created in the range; test accounts excluded. “Now” figures ignore the range.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {stats.map(([label, value, note]) => (
          <Card key={label} className="bg-white">
            <div className="font-mono text-[11px] tracking-[1.5px] text-muted uppercase">{label}</div>
            <div className="mt-1 text-[28px] font-extrabold">{value}</div>
            {note && <div className="text-xs text-muted">{note}</div>}
          </Card>
        ))}
      </div>
    </AdminShell>
  );
}
