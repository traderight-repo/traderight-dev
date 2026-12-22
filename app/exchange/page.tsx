import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { FEED_PAGE_SIZE, listFeed } from "@/lib/exchange";
import { Toast } from "../ui";
import { ago, CategoryChips, feedParams, plural } from "./feed";
import { RadiusControl } from "./radius";
import { SuburbPrompt } from "./suburb-form";

export const metadata = { title: "Discover · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

export default async function DiscoverPage({ searchParams }: PageProps<"/exchange">) {
  const user = await requireLanding("/exchange");
  const sp = await searchParams;
  const toast = <Toast message={typeof sp.toast === "string" ? sp.toast : undefined} />;
  if (!user.homeSuburb) return <>{toast}<SuburbPrompt /></>;

  const { r, c, page } = feedParams(sp);
  const rows = await listFeed(user, { radiusKm: r, category: c, page });
  const more = rows.length > FEED_PAGE_SIZE;
  const feed = rows.slice(0, FEED_PAGE_SIZE);
  const pageHref = (n: number) => `/exchange?${new URLSearchParams({ r: String(r), ...(c && { c }), ...(n > 1 && { page: String(n) }) })}`;

  return (
    <>
      {toast}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-[-0.5px]">Requests near you</h1>
          <p className="mt-0.5 text-sm text-muted">{plural(feed.length, "open request")} within {r} km of {user.homeSuburb}{(page > 1 || more) && ` · page ${page}`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <RadiusControl path="/exchange" r={r} c={c} />
          <Link href="/exchange/requests/new" className="rounded-card bg-amber px-4 py-3 font-extrabold text-navy hover:brightness-95">
            + Post a request
          </Link>
        </div>
      </div>
      <div className="mb-5"><CategoryChips path="/exchange" r={r} c={c} /></div>

      {feed.length === 0 && page > 1 ? (
        <div className="rounded-[14px] border border-dashed border-[#d6d0c1] bg-white px-5 py-16 text-center text-muted">
          <p className="text-[17px] font-bold text-navy">No more requests</p>
          <Link href={pageHref(1)} className="mt-1.5 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4">Back to page 1</Link>
        </div>
      ) : feed.length === 0 ? (
        <div className="rounded-[14px] border border-dashed border-[#d6d0c1] bg-white px-5 py-16 text-center text-muted">
          <p className="text-[17px] font-bold text-navy">No matches within {r} km — widen the radius</p>
          <p className="mt-1.5 text-sm">Or post a request yourself and let local members offer.</p>
        </div>
      ) : (
        <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
          {feed.map((it) => (
            <li key={it.id}>
              <Link
                href={`/exchange/requests/${it.id}`}
                className="flex h-full flex-col rounded-[14px] border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgb(22_36_74/0.12)]"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-md bg-navy px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.5px] text-white uppercase">{it.category}</span>
                  <span className="font-mono text-[11px] text-muted">{ago(it.createdAt)}</span>
                </div>
                {it.partNumber && <p className="mb-1 font-mono text-xs font-semibold tracking-[0.5px] text-muted">{it.partNumber}</p>}
                <p className="mb-3 line-clamp-3 font-bold leading-snug">{it.description}</p>
                <div className="mt-auto flex items-center justify-between gap-2 text-[12.5px] text-muted">
                  <span>{it.suburb} · {it.distanceKm.toFixed(1)} km</span>
                  <span><span className="font-semibold text-navy">{it.buyerFirstName}</span> · {plural(it.offerCount, "offer")}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || more) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between gap-3 text-sm font-semibold">
          {page > 1 ? <Link href={pageHref(page - 1)} className="rounded-card border border-line bg-white px-4 py-2.5 hover:border-navy">← Previous</Link> : <span />}
          {more && <Link href={pageHref(page + 1)} className="rounded-card border border-line bg-white px-4 py-2.5 hover:border-navy">More →</Link>}
        </nav>
      )}
    </>
  );
}
