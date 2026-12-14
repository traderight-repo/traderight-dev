import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { invitesOverview, inviteUrl } from "@/lib/invites";
import { Card } from "../../ui";
import { AdminShell } from "../shell";
import { revoke } from "./actions";
import { CreateCodesForm } from "./forms";

export const instant = false; // per-request session check; no useful static shell

const th = "font-mono text-[11px] tracking-[1.5px] text-muted uppercase";

export default async function InvitesPage() {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  await requireLanding("/admin");
  const codes = await invitesOverview();
  const now = new Date();

  return (
    <AdminShell>
      <h1 className="mb-6 text-[28px] font-extrabold tracking-[-0.5px]">Invites</h1>

      <Card className="mb-8 bg-white">
        <h2 className="mb-3 text-lg font-extrabold">Make codes to hand out</h2>
        <CreateCodesForm />
      </Card>

      <h2 className="mb-3 text-lg font-extrabold">Codes</h2>
      <Card className="overflow-x-auto bg-white">
        {codes.length === 0 ? <p className="text-muted">No codes yet.</p> : (
          <table className="w-full text-left text-sm">
            <thead className={th}>
              <tr className="border-b border-line"><th className="py-2">Code</th><th>For</th><th>Made (Perth)</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {codes.map((c) => {
                const status = c.usedById ? `Used by ${c.usedByName}` : c.revokedAt ? "Withdrawn" : c.expiresAt < now ? "Expired" : `Open until ${perthTime(c.expiresAt)}`;
                const open = !c.usedById && !c.revokedAt && c.expiresAt >= now;
                return (
                  <tr key={c.code} className="border-b border-line last:border-0">
                    <td className="py-3 font-mono">{c.code}</td>
                    <td className="[overflow-wrap:anywhere]">{c.email ?? c.note ?? "—"}</td>
                    <td>{perthTime(c.createdAt)}</td>
                    <td>{status}</td>
                    <td className="space-x-3 whitespace-nowrap">
                      {open && (
                        <>
                          <span className="font-mono text-xs text-muted select-all">{inviteUrl(c.code)}</span>
                          <form action={revoke} className="inline">
                            <input type="hidden" name="code" value={c.code} />
                            <button className="font-semibold text-red-700 underline">Withdraw</button>
                          </form>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </AdminShell>
  );
}
