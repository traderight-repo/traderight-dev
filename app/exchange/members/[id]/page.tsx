import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { memberReviews, memberStats } from "@/lib/reviews";
import { VerifiedBadge } from "../../../ui";
import { Report } from "../../../ui/report";
import { ago } from "../../feed";
import { MemberStats, Stars } from "../../member-stats";

export const instant = false; // per-request session check; no useful static shell

export default async function MemberPage({ params }: PageProps<"/exchange/members/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const stats = await memberStats(id);
  const me = id === user.id;
  if (!stats || (!stats.verified && !me)) notFound();
  const reviews = await memberReviews(id);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-5 rounded-[18px] bg-navy bg-stripes p-6 text-white">
        <div aria-hidden className="flex size-[72px] items-center justify-center rounded-2xl bg-amber text-2xl font-black text-navy">
          {stats.firstName.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold">{stats.firstName}{me && " (you)"}</h1>
            {stats.verified && <VerifiedBadge />}
          </div>
          {stats.suburb && <p className="mt-1 text-sm text-navy-muted"><span aria-hidden className="text-amber">◎</span> {stats.suburb}</p>}
        </div>
      </div>

      <MemberStats stats={stats} />

      <section aria-labelledby="reviews-title">
        <h2 id="reviews-title" className="mb-3 font-mono text-xs tracking-[1.5px] text-muted uppercase">Reviews ({reviews.length})</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-muted">No reviews yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-card border border-line bg-white px-4 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Stars n={r.stars} />
                  <span className="font-mono text-[11px] text-muted">As {r.role} · {ago(r.createdAt)}</span>
                </div>
                {r.comment && <p className="mt-1.5 text-sm whitespace-pre-line">{r.comment}</p>}
                <div className="mt-2 flex justify-between gap-2 text-xs text-muted">
                  <span>— {r.reviewerFirstName}</span>
                  <Report type="review" id={r.id} what={`${r.reviewerFirstName}'s review`} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 flex justify-between gap-3">
        <Link href="/exchange" className="text-sm font-semibold text-muted hover:text-navy">← Back to Discover</Link>
        {!me && <Report type="member" id={stats.id} what={stats.firstName} label={`Report ${stats.firstName}`} />}
      </div>
    </>
  );
}
