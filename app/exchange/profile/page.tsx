import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { formatPrice, myOffers, myRequests } from "@/lib/exchange";
import { memberStats } from "@/lib/reviews";
import { Card, VerifiedBadge } from "../../ui";
import { ago, plural } from "../feed";
import { MemberStats } from "../member-stats";
import { SuburbForm, SuburbPrompt } from "../suburb-form";

export const metadata = { title: "Profile · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

const heading = "mb-3 font-mono text-xs tracking-[1.5px] text-muted uppercase";
const row = "flex items-center justify-between gap-3 rounded-card border border-line bg-white px-4 py-3 hover:border-navy";
const status = (s: string) => (
  <span className={`flex-none rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${s === "accepted" || s === "completed" ? "bg-ok text-white" : "bg-paper text-navy"}`}>{s}</span>
);

export default async function ProfilePage() {
  const user = await requireLanding("/exchange");
  if (!user.homeSuburb) return <SuburbPrompt />;
  const [requests, offers, stats] = await Promise.all([myRequests(user.id), myOffers(user.id), memberStats(user.id)]);
  const initials = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-5 rounded-[18px] bg-navy bg-stripes p-6 text-white">
        <div aria-hidden className="flex size-[72px] items-center justify-center rounded-2xl bg-amber text-2xl font-black text-navy">{initials}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold">{user.name}</h1>
            <VerifiedBadge />
          </div>
          <p className="mt-1 text-sm text-navy-muted"><span aria-hidden className="text-amber">◎</span> {user.homeSuburb}</p>
        </div>
      </div>

      {stats && <MemberStats stats={stats} />}
      <p className="-mt-4 mb-6 text-xs"><Link href={`/exchange/members/${user.id}`} className="font-semibold text-navy underline">See your public profile</Link></p>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-[280px] flex-1 flex-col gap-6">
          <section>
            <h2 className={heading}>My requests ({requests.length})</h2>
            {requests.length === 0 ? (
              <p className="text-sm text-muted">No requests yet. <Link href="/exchange/requests/new" className="font-semibold text-navy underline">Post a request</Link></p>
            ) : (
              <ul className="flex flex-col gap-2">
                {requests.map((q) => (
                  <li key={q.id}>
                    <Link href={`/exchange/requests/${q.id}`} className={row}>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{q.description}</span>
                        <span className="text-xs text-muted">{q.suburb} · {plural(q.offerCount, "offer")} · {ago(q.createdAt)}</span>
                      </span>
                      {status(q.status)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className={heading}>My offers ({offers.length})</h2>
            {offers.length === 0 ? (
              <p className="text-sm text-muted">No offers yet. <Link href="/exchange" className="font-semibold text-navy underline">Find requests near you</Link></p>
            ) : (
              <ul className="flex flex-col gap-2">
                {offers.map((o) => (
                  <li key={o.id}>
                    <Link href={["accepted", "completed", "cancelled"].includes(o.status) ? `/exchange/threads/${o.id}` : `/exchange/requests/${o.requestId}`} className={row}>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{o.description}</span>
                        <span className="text-xs text-muted">
                          <span className="font-mono font-semibold text-navy">{formatPrice(o.priceCents)}</span> · {o.suburb} · {ago(o.createdAt)}
                        </span>
                      </span>
                      {status(o.status)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <Card className="w-full bg-white md:w-[320px]">
          <p className="mb-4 text-sm text-muted">Sets the centre of your Discover radius. Others only see your suburb.</p>
          <SuburbForm current={user.homeSuburb} />
        </Card>
      </div>
    </>
  );
}
