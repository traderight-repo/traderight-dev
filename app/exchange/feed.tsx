import type { ReactNode } from "react";
import Link from "next/link";
import { CATEGORIES, CATEGORY, type Category, isCategory } from "@/lib/categories";
import { DEFAULT_RADIUS_KM } from "@/lib/exchange";
import { Avatar, CategoryBadge, MemberBadge } from "../ui";

/** `r` (1–50 km, default 15), `c` (a category) and `page` (1–100, default 1) from Discover/Map searchParams. */
export function feedParams(sp: Record<string, string | string[] | undefined>) {
  const n = Math.round(Number(sp.r));
  const r = Number.isFinite(n) && sp.r ? Math.min(50, Math.max(1, n)) : DEFAULT_RADIUS_KM;
  const c = isCategory(sp.c) ? sp.c : undefined;
  const p = Number(sp.page);
  const page = Number.isInteger(p) && p >= 1 && p <= 100 ? p : 1;
  return { r, c, page };
}

/** Category chips: one row, scrolled sideways by the parent `FilterRow` on phones. */
export function CategoryChips({ path, r, c }: { path: string; r: number; c?: Category }) {
  const chip = (value: Category | undefined) => {
    const current = value === c;
    const cat = value && CATEGORY[value];
    return (
      <Link
        key={value ?? "all"} href={`${path}?${new URLSearchParams({ r: String(r), ...(value && { c: value }) })}`} scroll={false}
        aria-current={current ? "page" : undefined}
        className={`inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold md:min-h-9 ${current ? "bg-navy text-white" : `${cat ? cat.accent : "bg-secondary text-navy"} hover:brightness-95`}`}
      >
        {cat && <cat.Icon aria-hidden className="size-4" />}
        {cat ? cat.label : "All"}
      </Link>
    );
  };
  return (
    <nav aria-label="Category" className="flex flex-none gap-2">
      {chip(undefined)}
      {CATEGORIES.map(chip)}
    </nav>
  );
}

/** Radius + chips in one row that scrolls sideways on phones instead of wrapping (N4). */
export function FilterRow({ children }: { children: ReactNode }) {
  return <div className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">{children}</div>;
}

export function ago(date: Date, suffix = " ago") {
  const mins = Math.max(0, Math.round((Date.now() - date.getTime()) / 60_000));
  if (mins < 60) return `${mins}m${suffix}`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h${suffix}`;
  return `${Math.round(mins / 60 / 24)}d${suffix}`;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Post = {
  category: string; partNumber: string | null; quantity: number; description: string; photoUrl: string | null; suburb: string;
  createdAt: Date; buyerFirstName: string; buyerImage: string | null; buyerStatus?: string | null; distanceKm?: number;
};

/**
 * A request as a feed post: author, meta line, text, edge-to-edge photo. With `href` the body links to the permalink
 * and the text is clamped; `name` replaces the plain first name (e.g. a profile link); `children` go below.
 */
export function PostCard({ post: p, href, name, aside, children }: { post: Post; href?: string; name?: ReactNode; aside?: ReactNode; children?: ReactNode }) {
  const body = (
    <>
      <p className={`px-4 pb-3 text-[15px] leading-relaxed whitespace-pre-line ${href ? "line-clamp-4" : ""}`}>{p.description}</p>
      {p.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- public blob URL, no next/image remote config needed
        <img src={p.photoUrl} alt={`Photo for this ${isCategory(p.category) ? CATEGORY[p.category].label.toLowerCase() : ""} request`} loading="lazy" className="max-h-[560px] w-full bg-secondary object-cover" />
      )}
    </>
  );
  return (
    <article className="overflow-hidden rounded-card bg-card shadow-card">
      <header className="flex items-start gap-3 px-4 pt-4 pb-2">
        <Avatar name={p.buyerFirstName} src={p.buyerImage} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 font-semibold">{name ?? p.buyerFirstName} <MemberBadge status={p.buyerStatus} /></p>
          <p className="text-[13px] text-muted">
            {p.suburb} · {ago(p.createdAt, "")}{p.distanceKm != null && ` · ${p.distanceKm.toFixed(1)} km`}
          </p>
        </div>
        {aside}
      </header>
      <p className="flex flex-wrap items-center gap-2 px-4 pb-2 text-xs">
        <CategoryBadge category={p.category} />
        {p.quantity > 1 && <span className="font-semibold">Qty {p.quantity}</span>}
        {p.partNumber && <span className="font-mono text-muted">{p.partNumber}</span>}
      </p>
      {href ? <Link href={href} className="block hover:bg-surface-hover">{body}</Link> : body}
      {children}
    </article>
  );
}

/** Text button for a post's action row: tinted on hover, never lifted (F5). */
export const postAction = "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-control)] text-[15px] font-semibold text-muted hover:bg-surface-hover md:min-h-9";
