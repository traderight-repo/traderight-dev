import Link from "next/link";
import { CATEGORIES, type Category, DEFAULT_RADIUS_KM } from "@/lib/exchange";

/** `r` (1–50 km, default 15), `c` (a category) and `page` (1–100, default 1) from Discover/Map searchParams. */
export function feedParams(sp: Record<string, string | string[] | undefined>) {
  const n = Math.round(Number(sp.r));
  const r = Number.isFinite(n) && sp.r ? Math.min(50, Math.max(1, n)) : DEFAULT_RADIUS_KM;
  const c = (CATEGORIES as readonly unknown[]).includes(sp.c) ? (sp.c as Category) : undefined;
  const p = Number(sp.page);
  const page = Number.isInteger(p) && p >= 1 && p <= 100 ? p : 1;
  return { r, c, page };
}

export function CategoryChips({ path, r, c }: { path: string; r: number; c?: Category }) {
  const chip = (value: Category | undefined, label: string) => {
    const current = value === c;
    return (
      <Link
        key={label} href={`${path}?${new URLSearchParams({ r: String(r), ...(value && { c: value }) })}`} scroll={false}
        aria-current={current ? "page" : undefined}
        className={`inline-flex min-h-11 items-center rounded-full border px-3.5 py-1.5 text-[13px] md:min-h-0 font-semibold capitalize ${current ? "border-navy bg-navy text-white" : "border-line bg-white text-navy hover:border-navy"}`}
      >
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Category" className="flex flex-wrap gap-2">
      {chip(undefined, "All")}
      {CATEGORIES.map((cat) => chip(cat, cat))}
    </nav>
  );
}

export function ago(date: Date) {
  const mins = Math.max(0, Math.round((Date.now() - date.getTime()) / 60_000));
  if (mins < 60) return `${mins}m ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
  return `${Math.round(mins / 60 / 24)}d ago`;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
