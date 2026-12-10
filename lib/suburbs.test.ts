import { expect, test } from "vitest";
import { HOME_REGIONS } from "@/lib/member";
import { findSuburb, SUBURBS } from "@/lib/suburbs";

test("covers Perth and Peel with unique names, valid regions and centroids", () => {
  expect(SUBURBS.length).toBeGreaterThan(150);
  expect(new Set(SUBURBS.map((s) => s.name.toLowerCase())).size).toBe(SUBURBS.length);
  for (const s of SUBURBS) {
    expect(HOME_REGIONS).toContain(s.region);
    expect(s.lat).toBeGreaterThan(-33.1);
    expect(s.lat).toBeLessThan(-31.4);
    expect(s.lng).toBeGreaterThan(115.5);
    expect(s.lng).toBeLessThan(116.4);
  }
  expect(new Set(SUBURBS.map((s) => s.region)).size).toBe(HOME_REGIONS.length);
});

test("findSuburb is a case-insensitive exact match", () => {
  expect(findSuburb("  mount LAWLEY ")?.name).toBe("Mount Lawley");
  expect(findSuburb("Mandurah")?.region).toBe("Peel");
  expect(findSuburb("Mount")).toBeUndefined();
  expect(findSuburb("Sydney")).toBeUndefined();
  expect(findSuburb(42)).toBeUndefined();
});
