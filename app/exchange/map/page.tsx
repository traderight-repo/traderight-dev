import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { listFeed } from "@/lib/exchange";
import { CategoryChips, feedParams, plural } from "../feed";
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
      <h1 className="text-[26px] font-extrabold tracking-[-0.5px]">Map view</h1>
      <p className="mt-0.5 mb-4 text-sm text-muted">{plural(feed.length, "open request")} within {r} km of {user.homeSuburb}</p>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <RadiusControl path="/exchange/map" r={r} c={c} />
        <CategoryChips path="/exchange/map" r={r} c={c} />
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="isolate h-[50dvh] min-h-[300px] min-w-[300px] flex-1 overflow-hidden rounded-2xl border border-line md:h-[540px]">
          <MapView home={{ suburb: user.homeSuburb, lat: user.homeLat, lng: user.homeLng }} radiusKm={r} pins={[...pins.values()]} />
        </div>
        <section className="w-full rounded-[14px] border border-line bg-white p-4 md:w-[300px]">
          <h2 className="mb-2.5 font-mono text-[11px] tracking-[1px] text-muted uppercase">In range</h2>
          {pins.size === 0 && <p className="text-sm text-muted">No matches within {r} km — widen the radius.</p>}
          <ul className="flex flex-col gap-2">
            {[...pins.values()].flatMap((p) => p.requests.map((q) => (
              <li key={q.id}>
                <Link href={`/exchange/requests/${q.id}`} className="block rounded-lg px-2 py-1.5 hover:bg-paper">
                  <span className="block truncate text-sm font-semibold">{q.description}</span>
                  <span className="text-xs text-muted">{p.suburb} · {p.distanceKm.toFixed(1)} km</span>
                </Link>
              </li>
            )))}
          </ul>
        </section>
      </div>
    </>
  );
}
