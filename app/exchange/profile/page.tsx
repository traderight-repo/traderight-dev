import Link from "next/link";
import { ClipboardList, Tag } from "lucide-react";
import { requireLanding } from "@/lib/access";
import { formatPrice, myOffers, myRequests } from "@/lib/exchange";
import { memberReviews, memberStats } from "@/lib/reviews";
import { Card, EmptyState, StatusChip } from "../../ui";
import { ago, plural } from "../feed";
import { MemberStats, ProfileHeader, ProfileTabs, ReviewList } from "../member-stats";
import { SuburbForm, SuburbPrompt } from "../suburb-form";
import { AvatarForm } from "./avatar-form";

export const metadata = { title: "Profile · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

const TABS: [string, string][] = [["requests", "Posts"], ["offers", "Offers"], ["reviews", "Reviews"]];
const row = "flex items-center justify-between gap-3 rounded-card bg-card px-4 py-3 shadow-card hover:bg-surface-hover";
const ctaLink = "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 py-2 font-semibold md:min-h-10";

export default async function ProfilePage({ searchParams }: PageProps<"/exchange/profile">) {
  const user = await requireLanding("/exchange");
  if (!user.homeSuburb) return <SuburbPrompt />;
  const requested = (await searchParams).tab;
  const tab = TABS.some(([k]) => k === requested) ? String(requested) : "requests";
  const stats = await memberStats(user.id);

  return (
    <>
      <ProfileHeader name={user.name} image={stats?.image} suburb={user.homeSuburb} status={user.verificationStatus}>
        <AvatarForm hasPhoto={!!stats?.image} />
        <Link href="#edit-details" className={`${ctaLink} bg-secondary text-navy hover:brightness-95`}>Edit profile</Link>
      </ProfileHeader>

      {stats && <MemberStats stats={stats} />}
      <p className="-mt-2 mb-4 text-[13px]">
        <Link href={`/exchange/members/${user.id}`} className="inline-flex min-h-11 items-center font-semibold underline">See your public profile</Link>
      </p>

      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-[280px] flex-1">
          <ProfileTabs path="/exchange/profile" current={tab} tabs={TABS} />
          {tab === "requests" && <Requests userId={user.id} />}
          {tab === "offers" && <Offers userId={user.id} />}
          {tab === "reviews" && <ReviewList reviews={await memberReviews(user.id)} />}
        </div>
        <Card id="edit-details" className="w-full scroll-mt-28 md:w-[320px]">
          <h2 className="text-[17px] font-semibold">Edit details</h2>
          <p className="mt-1 mb-4 text-sm text-muted">Your home suburb sets the centre of your Discover radius. Others only see your suburb.</p>
          <SuburbForm current={user.homeSuburb} />
        </Card>
      </div>
    </>
  );
}

async function Requests({ userId }: { userId: string }) {
  const requests = await myRequests(userId);
  if (requests.length === 0) {
    return (
      <EmptyState icon={<ClipboardList className="size-8" />} title="No posts yet" body="Post what you need and nearby sparkies can make offers."
        action={<Link href="/exchange/requests/new" className={`${ctaLink} bg-amber text-navy hover:brightness-95`}>Post a request</Link>} />
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {requests.map((q) => (
        <li key={q.id}>
          <Link href={`/exchange/requests/${q.id}`} className={row}>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{q.description}</span>
              <span className="text-[13px] text-muted">{q.suburb} · {plural(q.offerCount, "offer")} · {ago(q.createdAt)}</span>
            </span>
            <StatusChip kind="request" status={q.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function Offers({ userId }: { userId: string }) {
  const offers = await myOffers(userId);
  if (offers.length === 0) {
    return (
      <EmptyState icon={<Tag className="size-8" />} title="No offers yet" body="Offer on requests near you to start an exchange."
        action={<Link href="/exchange" className={`${ctaLink} bg-navy text-white hover:bg-navy-deep`}>Find requests near you</Link>} />
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {offers.map((o) => (
        <li key={o.id}>
          <Link href={["accepted", "completed", "cancelled"].includes(o.status) ? `/exchange/threads/${o.id}` : `/exchange/requests/${o.requestId}`} className={row}>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{o.description}</span>
              <span className="text-[13px] text-muted">
                <span className="font-semibold text-navy">{formatPrice(o.priceCents)}</span> · {o.suburb} · {ago(o.createdAt)}
              </span>
            </span>
            <StatusChip kind="offer" status={o.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
