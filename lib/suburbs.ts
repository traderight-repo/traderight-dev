// server-only: holds every Australian locality (~600 KB). Client components search through /api/suburbs.
import { LOCALITIES } from "@/lib/au-localities";
import type { State } from "@/lib/states";

/** `label` ("Richmond VIC 3121") is what is stored, since names repeat across and within states. */
export type Suburb = { label: string; name: string; state: State; postcode: string; lat: number; lng: number };

export const SUBURBS: Suburb[] = Object.entries(LOCALITIES)
  .flatMap(([state, rows]) => rows.split(";").map((row) => {
    const [name, postcode, lat, lng] = row.split("|");
    return { label: `${name} ${state} ${postcode}`, name, state: state as State, postcode, lat: Number(lat), lng: Number(lng) };
  }))
  .sort((a, b) => (a.label < b.label ? -1 : 1));

const byLabel = new Map(SUBURBS.map((s) => [s.label.toLowerCase(), s]));

// legacy rows hold a plain Perth-pilot name ("Subiaco"): resolve it in WA, nearest the CBD when a name has several postcodes
const PERTH = { lat: -31.9523, lng: 115.8613 };
const fromPerth = (s: Suburb) => (s.lat - PERTH.lat) ** 2 + (s.lng - PERTH.lng) ** 2;
const legacyWa = new Map<string, Suburb>();
for (const s of SUBURBS) {
  const key = s.name.toLowerCase(), had = legacyWa.get(key);
  if (s.state === "WA" && (!had || fromPerth(s) < fromPerth(had))) legacyWa.set(key, s);
}

/** Case-insensitive exact match on a label ("richmond vic 3121"), or a legacy plain WA name ("mount lawley"). */
export function findSuburb(label: unknown): Suburb | undefined {
  if (typeof label !== "string") return undefined;
  const key = label.trim().replace(/\s+/g, " ").toLowerCase();
  return byLabel.get(key) ?? legacyWa.get(key);
}

/** Up to `limit` labels starting with the query ("richmond", "richmond vic") or whose postcode starts with it ("312"). */
export function searchSuburbs(query: string, limit = 10): string[] {
  const q = query.trim().replace(/\./g, "").replace(/\s+/g, " ").toLowerCase(); // "St. Kilda" → "st kilda"
  if (q.length < 2) return [];
  const digits = /^\d+$/.test(q);
  return SUBURBS.filter((s) => (digits ? s.postcode.startsWith(q) : s.label.toLowerCase().replace(/\./g, "").startsWith(q)))
    .sort((a, b) => Number(a.name.toLowerCase() !== q) - Number(b.name.toLowerCase() !== q)) // "richmond": every Richmond before Richmond East
    .slice(0, limit)
    .map((s) => s.label);
}
