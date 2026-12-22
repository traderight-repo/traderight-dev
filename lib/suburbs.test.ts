import { expect, test } from "vitest";
import { STATES } from "@/lib/states";
import { findSuburb, searchSuburbs, SUBURBS } from "@/lib/suburbs";

test("covers every state with unique labels and Australian centroids", () => {
  expect(SUBURBS.length).toBeGreaterThan(15000);
  expect(new Set(SUBURBS.map((s) => s.label)).size).toBe(SUBURBS.length);
  expect(new Set(SUBURBS.map((s) => s.state))).toEqual(new Set(STATES));
  for (const s of SUBURBS) {
    expect(s.label).toBe(`${s.name} ${s.state} ${s.postcode}`);
    expect(s.postcode).toMatch(/^\d{4}$/);
    expect(s.lat).toBeGreaterThanOrEqual(-55);
    expect(s.lat).toBeLessThanOrEqual(-9);
    expect(s.lng).toBeGreaterThanOrEqual(96);
    expect(s.lng).toBeLessThanOrEqual(169);
  }
});

test("a name shared across states resolves by its label", () => {
  const vic = findSuburb("Richmond VIC 3121");
  const nsw = findSuburb("  richmond   nsw 2753 ");
  expect([vic?.state, nsw?.state]).toEqual(["VIC", "NSW"]);
  expect(vic!.lat).toBeLessThan(-37); // Melbourne, not western Sydney
  expect(findSuburb("Richmond VIC 2753")).toBeUndefined();
});

test("a legacy plain Perth name resolves in WA", () => {
  expect(findSuburb("  mount LAWLEY ")?.label).toBe("Mount Lawley WA 6050");
  expect(findSuburb("Perth")?.label).toBe("Perth WA 6000"); // not Perth TAS, and the CBD of several WA postcodes
  expect(findSuburb("Mandurah")?.state).toBe("WA");
  expect(findSuburb("Sydney")).toBeUndefined(); // plain names are WA only
  expect(findSuburb("Mount")).toBeUndefined();
  expect(findSuburb(42)).toBeUndefined();
});

test("search returns up to 10 labels by name or postcode prefix", () => {
  const byName = searchSuburbs("richmond");
  expect(byName.length).toBeLessThanOrEqual(10);
  expect(byName).toContain("Richmond VIC 3121");
  expect(searchSuburbs("Richmond vic")).toEqual(["Richmond VIC 3121"]);
  expect(searchSuburbs("St. Kilda")).toContain("St Kilda VIC 3182");
  expect(searchSuburbs("6050")).toContain("Mount Lawley WA 6050");
  expect(searchSuburbs("r")).toEqual([]);
  expect(searchSuburbs("zzzz")).toEqual([]);
});
