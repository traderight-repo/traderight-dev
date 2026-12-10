import { expect, test } from "vitest";
import { validateMember } from "@/lib/member";

const good = { name: "Sam Sparky", phone: "+61 412 345 678", licenceNumber: "ew 123-456", licenceState: "wa", homeRegion: "Peel" };

test("normalises valid input", () => {
  expect(validateMember(good)).toEqual({
    ok: true,
    data: { name: "Sam Sparky", phone: "0412345678", licenceNumber: "EW123456", licenceState: "WA", homeRegion: "Peel" },
  });
});

test("defaults licence state to WA", () => {
  const r = validateMember({ ...good, licenceState: undefined });
  expect(r.ok && r.data.licenceState).toBe("WA");
});

test("reports every bad field at once", () => {
  const r = validateMember({ name: " ", phone: "12345", licenceNumber: "not-a-licence", licenceState: "NSW", homeRegion: "Sydney" });
  expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["homeRegion", "licenceNumber", "licenceState", "name", "phone"]);
});

test("rejects non-string values", () => {
  expect(validateMember({ ...good, licenceNumber: 123456 }).ok).toBe(false);
});

test("home suburb is optional, validated when present, and implies the region", () => {
  expect(validateMember({ ...good, homeSuburb: "" }).ok).toBe(true);
  const bad = validateMember({ ...good, homeSuburb: "Atlantis" });
  expect(bad.ok ? [] : Object.keys(bad.errors)).toEqual(["homeSuburb"]);
  const r = validateMember({ ...good, homeRegion: undefined, homeSuburb: "mandurah" });
  expect(r.ok && [r.data.homeSuburb, r.data.homeRegion]).toEqual(["Mandurah", "Peel"]);
});
