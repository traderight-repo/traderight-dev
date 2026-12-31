import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { memberReviews, memberStats } from "@/lib/reviews";
import { Report } from "../../../ui/report";
import { MemberStats, ProfileHeader, ProfileTabs, ReviewList } from "../../member-stats";

export const instant = false; // per-request session check; no useful static shell

export default async function MemberPage({ params }: PageProps<"/exchange/members/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const stats = await memberStats(id);
  const me = id === user.id;
  if (!stats || (stats.status !== "verified" && stats.status !== "pending" && !me)) notFound();
  const reviews = await memberReviews(id);

  return (
    <>
      <ProfileHeader name={stats.firstName} image={stats.image} suburb={stats.suburb} status={stats.status}>
        {me && (
          <Link href="/exchange/profile" className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-secondary px-4 font-semibold hover:brightness-95 md:min-h-10">
            This is you · Edit profile
          </Link>
        )}
      </ProfileHeader>
      <MemberStats stats={stats} />
      <ProfileTabs path={`/exchange/members/${id}`} current="reviews" tabs={[["reviews", `Reviews (${reviews.length})`]]} />
      <ReviewList reviews={reviews} />

      <div className="mt-8 flex justify-between gap-3">
        <Link href="/exchange" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted hover:text-navy">← Back to Discover</Link>
        {!me && <Report type="member" id={stats.id} what={stats.firstName} label={`Report ${stats.firstName}`} />}
      </div>
    </>
  );
}
