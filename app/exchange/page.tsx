import Link from "next/link";
import { ArrowRight, ImagePlus, SearchX, Tag } from "lucide-react";
import { requireLanding } from "@/lib/access";
import { avatarSrc } from "@/lib/photos";
import { FEED_PAGE_SIZE, listFeed } from "@/lib/exchange";
import { Avatar, Card, EmptyState, Toast } from "../ui";
import { CategoryChips, feedParams, FilterRow, plural, PostCard, postAction } from "./feed";
import { OnboardingCard } from "./onboarding-card";
import { RadiusControl } from "./radius";
import { SuburbPrompt } from "./suburb-form";

export const metadata = { title: "Discover · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

export default async function DiscoverPage({ searchParams }: PageProps<"/exchange">) {
  const user = await requireLanding("/exchange");
  const sp = await searchParams;
  const toast = <Toast message={typeof sp.toast === "string" ? sp.toast : undefined} />;
  if (!user.homeSuburb) return <>{toast}<div className="mx-auto mb-4 max-w-[680px]"><OnboardingCard userId={user.id} /></div><SuburbPrompt /></>;

  const { r, c, page } = feedParams(sp);
  const rows = await listFeed(user, { radiusKm: r, category: c, page });
  const more = rows.length > FEED_PAGE_SIZE;
  const feed = rows.slice(0, FEED_PAGE_SIZE);
  const pageHref = (n: number) => `/exchange?${new URLSearchParams({ r: String(r), ...(c && { c }), ...(n > 1 && { page: String(n) }) })}`;
  const first = user.name.trim().split(/\s+/)[0];

  return (
    <div className="mx-auto flex max-w-[680px] flex-col gap-4">
      {toast}
      <h1 className="sr-only">Requests near you</h1>
      <OnboardingCard userId={user.id} />
      <Card className="p-3">
        <div className="flex items-center gap-2">
          <Avatar name={user.name} src={avatarSrc(user.id, user.image)} />
          <Link href="/exchange/requests/new" className="flex min-h-11 flex-1 items-center rounded-full bg-paper px-4 text-[15px] text-muted hover:bg-secondary">
            What do you need, {first}?
          </Link>
        </div>
        <div className="mt-2 flex border-t border-line pt-1">
          <Link href="/exchange/requests/new#photo" className={postAction}>
            <ImagePlus aria-hidden className="size-5 text-ok" /> Photo
          </Link>
        </div>
      </Card>

      <FilterRow>
        <RadiusControl path="/exchange" r={r} c={c} />
        <CategoryChips path="/exchange" r={r} c={c} />
      </FilterRow>
      <p className="text-sm text-muted">
        {plural(feed.length, "open request")} within {r} km of {user.homeSuburb}
        {page > 1 && <> · older requests · <Link href={pageHref(1)} className="font-semibold text-navy underline underline-offset-4">Back to the newest</Link></>}
      </p>

      {feed.length === 0 && page > 1 ? (
        <EmptyState title="No more requests" action={<Link href={pageHref(1)} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4">Back to the newest</Link>} />
      ) : feed.length === 0 ? (
        <EmptyState
          icon={<SearchX className="size-8" />} title={`No matches within ${r} km — widen the radius`}
          body="Or post a request yourself and let local members offer."
          action={<Link href="/exchange/requests/new" className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-amber px-4 font-semibold text-navy hover:brightness-95">Post a request</Link>}
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {feed.map((it) => {
            const href = `/exchange/requests/${it.id}`;
            return (
              <li key={it.id}>
                <PostCard post={it} href={href}>
                  <p className="px-4 py-2 text-[13px] text-muted">{plural(it.offerCount, "offer")}</p>
                  <div className="mx-4 flex gap-1 border-t border-line py-1">
                    <Link href={`${href}#offer`} className={postAction}><Tag aria-hidden className="size-5" /> Make offer<span className="sr-only"> to {it.buyerFirstName}</span></Link>
                    <Link href={href} className={postAction}><ArrowRight aria-hidden className="size-5" /> View<span className="sr-only"> {it.buyerFirstName}&apos;s request</span></Link>
                  </div>
                </PostCard>
              </li>
            );
          })}
        </ul>
      )}
      {more && (
        <Link href={pageHref(page + 1)} className="flex min-h-11 items-center justify-center rounded-card bg-card font-semibold text-navy shadow-card hover:bg-surface-hover">
          Load more
        </Link>
      )}
    </div>
  );
}
