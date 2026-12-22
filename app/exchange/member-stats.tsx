import type { memberStats } from "@/lib/reviews";
import { LocalTime } from "../ui/local-time";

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
    <section aria-label="Member stats" className="mb-6">
      <dl className="grid grid-cols-3 overflow-hidden rounded-card border border-line bg-white">
        {items.map(([value, label, sub]) => (
          <div key={label} className="flex flex-col-reverse items-center border-r border-line px-2 py-4 text-center last:border-r-0">
            <dt className="mt-1 font-mono text-[10px] tracking-[1px] text-muted uppercase">
              {label}{sub && <span className="block normal-case tracking-normal">{sub}</span>}
            </dt>
            <dd className="font-mono text-[22px] font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted">Member since <LocalTime date={stats.memberSince} options={MONTH_YEAR} /></p>
    </section>
  );
}
