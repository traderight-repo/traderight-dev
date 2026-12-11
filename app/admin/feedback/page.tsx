import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { perthTime } from "@/lib/admin";
import { listFeedback } from "@/lib/feedback";
import { Card } from "../../ui";
import { AdminShell } from "../shell";
import { markDone } from "./actions";

export const instant = false; // per-request session check; no useful static shell

export default async function FeedbackPage({ searchParams }: PageProps<"/admin/feedback">) {
  // every /admin page must make this call itself: layouts don't re-run on client navigation
  await requireLanding("/admin");
  const done = (await searchParams).show === "done";
  const items = await listFeedback(done);
  const tab = (on: boolean) => `rounded-card border border-line px-3 py-2 font-semibold ${on ? "bg-navy text-white" : "bg-white"}`;

  return (
    <AdminShell>
      <h1 className="mb-4 text-[28px] font-extrabold tracking-[-0.5px]">Feedback</h1>
      <nav aria-label="Show" className="mb-6 flex gap-2 text-sm">
        <Link href="/admin/feedback" aria-current={!done ? "page" : undefined} className={tab(!done)}>Open</Link>
        <Link href="/admin/feedback?show=done" aria-current={done ? "page" : undefined} className={tab(done)}>Done</Link>
      </nav>
      {items.length === 0 && <p className="text-muted">{done ? "Nothing marked done yet." : "No open feedback."}</p>}
      <ul className="space-y-3">
        {items.map((f) => (
          <li key={f.id}>
            <Card className="bg-white">
              <div className="mb-2 text-xs text-muted">
                {perthTime(f.createdAt)} · <Link href={`/admin/users/${f.memberId}`} className="font-semibold underline">{f.memberName}</Link> · on <span className="font-mono">{f.path}</span>
              </div>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{f.message}</p>
              {done ? (
                <p className="mt-3 text-sm text-muted">Done {f.doneAt && perthTime(f.doneAt)}{f.adminNote && ` — ${f.adminNote}`}</p>
              ) : (
                <form action={markDone} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={f.id} />
                  <label htmlFor={`note-${f.id}`} className="sr-only">Note (optional)</label>
                  <input id={`note-${f.id}`} name="note" maxLength={500} placeholder="Note (optional), e.g. fixed in release 3" className="field-input flex-1" />
                  <button className="rounded-card bg-navy px-4 py-3 font-bold text-white">Mark done</button>
                </form>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
