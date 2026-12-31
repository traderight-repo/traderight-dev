import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { listFeed } from "@/lib/exchange";
import { CategoryBadge } from "../../ui";
import { CategoryChips, feedParams, FilterRow, plural } from "../feed";
import { RadiusControl } from "../radius";
import { SuburbPrompt } from "../suburb-form";
import { MapView, type Pin } from "./map-view";

export const metadata = { title: "Map · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

export default async function MapPage({ searchParams }: PageProps<"/exchange/map">) {
  const user = await requireLanding("/exchange");
  if (!user.homeSuburb || user.homeLat == null || user.homeLng == null) return <SuburbPrompt />;

  const { r, c } = feedParams(await searchParams);
  const feed = await listFeed(user, { radiusKm: r, category: c });
  // one pin per suburb centroid (requests never carry anything finer)
  const pins = new Map<string, Pin>();
  for (const it of feed) {
    const pin = pins.get(it.suburb) ?? { suburb: it.suburb, lat: it.lat, lng: it.lng, distanceKm: it.distanceKm, requests: [] };
    pin.requests.push({ id: it.id, category: it.category, description: it.description });
    pins.set(it.suburb, pin);
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Map view</h1>
      <p className="mt-0.5 mb-4 text-sm text-muted">{plural(feed.length, "open request")} within {r} km of {user.homeSuburb}</p>
      <div className="mb-4">
        <FilterRow>
          <RadiusControl path="/exchange/map" r={r} c={c} />
          <CategoryChips path="/exchange/map" r={r} c={c} />
        </FilterRow>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="isolate h-[50dvh] min-h-[300px] min-w-[300px] flex-1 overflow-hidden rounded-card shadow-card md:h-[540px]">
          <MapView home={{ suburb: user.homeSuburb, lat: user.homeLat, lng: user.homeLng }} radiusKm={r} pins={[...pins.values()]} />
        </div>
        <section className="w-full rounded-card bg-card p-4 shadow-card md:w-[300px]">
          <h2 className="mb-2.5 text-[15px] font-semibold">In range</h2>
          {pins.size === 0 && <p className="text-sm text-muted">No matches within {r} km — widen the radius.</p>}
          <ul className="flex flex-col gap-2">
            {[...pins.values()].flatMap((p) => p.requests.map((q) => (
              <li key={q.id}>
                <Link href={`/exchange/requests/${q.id}`} className="block rounded-[var(--radius-control)] px-2 py-1.5 hover:bg-surface-hover">
                  <span className="block truncate text-sm font-semibold">{q.description}</span>
                  <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    <CategoryBadge category={q.category} />{p.suburb} · {p.distanceKm.toFixed(1)} km
                  </span>
                </Link>
              </li>
            )))}
          </ul>
        </section>
      </div>
    </>
  );
}
