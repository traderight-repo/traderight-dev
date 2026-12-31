import type { ReactNode } from "react";
import Link from "next/link";
import { MapPin, Star } from "lucide-react";
import type { memberReviews, memberStats } from "@/lib/reviews";
import { Avatar, Card, EmptyState, MemberBadge } from "../ui";
import { LocalTime } from "../ui/local-time";
import { Report } from "../ui/report";
import { ago } from "./feed";

type Stats = NonNullable<Awaited<ReturnType<typeof memberStats>>>;
type Rating = Stats["asSeller"];

const MONTH_YEAR: Intl.DateTimeFormatOptions = { month: "short", year: "numeric" };

export function Stars({ n }: { n: number }) {
  return (
    <span className="text-amber-dark">
      <span aria-hidden>{"★".repeat(n)}<span className="text-line">{"★".repeat(5 - n)}</span></span>
      <span className="sr-only">{n} out of 5 stars</span>
    </span>
  );
}

/** Cover band, large avatar overlapping it, name, suburb; `children` are own-profile controls. */
export function ProfileHeader({ name, image, suburb, status, children }: {
  name: string; image?: string | null; suburb?: string | null; status?: string | null; children?: ReactNode;
}) {
  return (
    <section aria-label="Profile" className="mb-4 overflow-hidden rounded-card bg-card shadow-card">
      <div aria-hidden className="h-28 bg-navy bg-stripes md:h-40" />
      <div className="flex flex-col items-center gap-3 px-5 pb-5 md:flex-row md:items-end md:gap-5">
        <Avatar name={name} src={image} size={120} className="-mt-14 ring-4 ring-card md:-mt-12" />
        <div className="min-w-0 flex-1 text-center md:pb-1 md:text-left">
          <h1 className="text-[28px] leading-tight font-bold">
            {name} <MemberBadge status={status} />
          </h1>
          {suburb && (
            <p className="mt-1 inline-flex items-center gap-1 text-[15px] text-muted">
              <MapPin aria-hidden className="size-4" /> {suburb}
            </p>
          )}
        </div>
        {children && <div className="flex flex-wrap items-start justify-center gap-2 md:justify-end md:pb-1">{children}</div>}
      </div>
    </section>
  );
}

/** Server-rendered tabs: each is a link to `?tab=key`, the current one marked aria-current. */
export function ProfileTabs({ path, current, tabs }: { path: string; current: string; tabs: [key: string, label: string][] }) {
  return (
    <nav aria-label="Profile sections" className="mb-4 flex overflow-x-auto rounded-card bg-card px-2 shadow-card">
      {tabs.map(([key, label]) => (
        <Link
          key={key} href={`${path}?tab=${key}`} scroll={false} aria-current={key === current ? "page" : undefined}
          className="inline-flex min-h-12 items-center border-b-[3px] border-transparent px-4 font-semibold whitespace-nowrap text-muted hover:bg-surface-hover aria-[current=page]:border-navy aria-[current=page]:text-navy"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Completed count and buyer/seller ratings, shared by the own Profile tab and public member pages. Never contact details. */
export function MemberStats({ stats }: { stats: Stats }) {
  const items: [string, string, string?][] = [
    [String(stats.completed), "Completed", stats.completed === 1 ? "exchange" : "exchanges"],
    ...(["asSeller", "asBuyer"] as const).map((k): [string, string, string?] => {
      const r: Rating = stats[k];
      return [r ? `★ ${r.average.toFixed(1)}` : "—", k === "asSeller" ? "As seller" : "As buyer",
        r ? `${r.count} review${r.count === 1 ? "" : "s"}` : "No reviews yet"];
    }),
  ];
  return (
    <section aria-label="Member stats" className="mb-4">
      <dl className="grid grid-cols-3 overflow-hidden rounded-card bg-card shadow-card">
        {items.map(([value, label, sub]) => (
          <div key={label} className="flex flex-col-reverse items-center border-r border-line px-2 py-4 text-center last:border-r-0">
            <dt className="mt-1 text-[13px] font-semibold text-muted">
              {label}{sub && <span className="block font-normal">{sub}</span>}
            </dt>
            <dd className="text-[22px] font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-muted">Member since <LocalTime date={stats.memberSince} options={MONTH_YEAR} /></p>
    </section>
  );
}

type Review = Awaited<ReturnType<typeof memberReviews>>[number];

export function ReviewList({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return <EmptyState icon={<Star className="size-8" />} title="No reviews yet" body="Reviews appear after a completed exchange." />;
  return (
    <ul className="flex flex-col gap-3">
      {reviews.map((r) => (
        <li key={r.id}>
          <Card className="flex gap-3 p-4">
            <Avatar name={r.reviewerFirstName} src={r.reviewerImage} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{r.reviewerFirstName}</span>
                <span className="text-[13px] text-muted">As {r.role} · {ago(r.createdAt)}</span>
              </div>
              <Stars n={r.stars} />
              {r.comment && <p className="mt-1 text-[15px] whitespace-pre-line">{r.comment}</p>}
              <div className="mt-1 flex justify-end text-[13px] text-muted">
                <Report type="review" id={r.id} what={`${r.reviewerFirstName}'s review`} />
              </div>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
