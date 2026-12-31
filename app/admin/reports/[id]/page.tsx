import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { CATEGORY, isCategory } from "@/lib/categories";
import { reportDetail, type ReportDetail } from "@/lib/moderation";
import { Card, Toast } from "../../../ui";
import { AdminShell } from "../../shell";
import { ResolveForm } from "./form";

export const instant = false; // per-request session check; no useful static shell

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function Fields({ rows }: { rows: [string, string | number | null | undefined][] }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents"><dt className="font-mono text-[11px] tracking-[1.5px] text-muted uppercase">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{v ?? "—"}</dd></div>
      ))}
    </dl>
  );
}

const hidden = (at: Date | null) => (at ? `Hidden ${perthTime(at)}` : "Visible");

function Target({ target }: { target: ReportDetail["target"] }) {
  if (!target) return <p className="text-sm text-muted">The reported item no longer exists.</p>;
  switch (target.kind) {
    case "request": {
      const r = target.request;
      return <Fields rows={[["Description", r.description], ["Category", isCategory(r.category) ? CATEGORY[r.category].label : r.category], ["Part number", r.partNumber], ["Suburb", r.suburb],
        ["Status", r.status], ["Posted (Perth)", perthTime(r.createdAt)], ["Visibility", hidden(r.hiddenAt)]]} />;
    }
    case "offer": {
      const o = target.offer;
      return <Fields rows={[["On request", o.requestDescription], ["Price", dollars(o.priceCents)], ["Details", o.details],
        ["Pickup suburb", o.pickupSuburb], ["Status", o.status], ["Offered (Perth)", perthTime(o.createdAt)], ["Visibility", hidden(o.hiddenAt)]]} />;
    }
    case "review": {
      const v = target.review;
      return <Fields rows={[["Stars", `${v.stars}★`], ["Comment", v.comment], ["About", `${v.revieweeFirstName} (as ${v.revieweeRole})`],
        ["Written (Perth)", perthTime(v.createdAt)], ["Visibility", hidden(v.hiddenAt)]]} />;
    }
    case "member": {
      const m = target.member;
      return <Fields rows={[["Name", m.name], ["Suburb", m.suburb], ["Status", m.status], ["Joined (Perth)", perthTime(m.createdAt)]]} />;
    }
    case "exchange": {
      const x = target.exchange;
      const names: Record<string, string> = { [x.buyerId]: `${x.buyerName} (buyer)`, [x.sellerId]: `${x.sellerName} (seller)` };
      return (
        <>
          <Fields rows={[["Request", x.description], ["Price", dollars(x.priceCents)], ["Details", x.details], ["Pickup suburb", x.pickupSuburb],
            ["Buyer", x.buyerName], ["Seller", x.sellerName], ["Status", x.status],
            ["Completed (Perth)", x.completedAt && perthTime(x.completedAt)],
            ["Cancelled (Perth)", x.cancelledAt && `${perthTime(x.cancelledAt)}${x.cancelReason ? ` — ${x.cancelReason}` : ""}`]]} />
          <h3 className="mt-6 mb-1 font-extrabold">Chat</h3>
          <p className="mb-3 text-xs text-muted">This is a private conversation. Your view is recorded in the audit log.</p>
          {target.messages.length === 0 ? (
            <p className="text-sm text-muted">No messages.</p>
          ) : (
            <ol className="space-y-2 text-sm">
              {target.messages.map((m) => (
                <li key={m.id} className="rounded-card border border-line p-3">
                  <div className="font-mono text-[11px] tracking-[1px] text-muted">{names[m.senderId] ?? "Unknown"} · {perthTime(m.createdAt)}</div>
                  <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                </li>
              ))}
            </ol>
          )}
        </>
      );
    }
  }
}

export default async function ReportPage({ params, searchParams }: PageProps<"/admin/reports/[id]">) {
  // admins land on /admin, so this is the admin-only gate
  const admin = await requireLanding("/admin");
  const { id } = await params;
  const { toast } = await searchParams;
  const detail = await reportDetail(admin.id, id);
  if (!detail) notFound();
  const { report: r, target } = detail;

  return (
    <AdminShell>
      <Link href="/admin/reports" className="text-sm font-semibold underline">← Reports</Link>
      <h1 className="mt-4 mb-6 text-[28px] font-extrabold tracking-[-0.5px] capitalize">{r.targetType} report</h1>
      <Card className="mb-6 bg-white">
        <Fields rows={[["Reporter", r.reporterFirstName], ["Reason", r.reason], ["Reported (Perth)", perthTime(r.createdAt)],
          ["Status", r.resolvedAt ? `${r.status} ${perthTime(r.resolvedAt)}` : r.status]]} />
      </Card>
      <h2 className="mb-3 text-lg font-extrabold">Reported {r.targetType}</h2>
      <Card className="mb-6 bg-white">
        <Target target={target} />
        <p className="mt-4 text-sm">
          <Link href={`/admin/users/${r.targetUserId}`} className="font-semibold underline">
            {r.targetType === "member" ? "Open member to suspend" : "Open member"}
          </Link>
        </p>
      </Card>
      {r.status === "open" && (
        <Card className="bg-white">
          <ResolveForm reportId={r.id} canHide={["request", "offer", "review"].includes(r.targetType)} />
        </Card>
      )}
      <Toast message={typeof toast === "string" ? toast : undefined} />
    </AdminShell>
  );
}
