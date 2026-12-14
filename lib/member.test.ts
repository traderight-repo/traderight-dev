import { expect, test } from "vitest";
import { validateMember } from "@/lib/member";

const good = { name: "Sam Sparky", phone: "+61 412 345 678", licenceNumber: "ew 123-456", licenceState: "wa", homeRegion: "wa" };

test("normalises valid input", () => {
  expect(validateMember(good)).toEqual({
    ok: true,
    data: { name: "Sam Sparky", phone: "0412345678", licenceNumber: "EW123456", licenceState: "WA", homeRegion: "WA" },
  });
});

test("licence state defaults to the home suburb's state", () => {
  const r = validateMember({ ...good, licenceState: undefined, homeSuburb: "Richmond VIC 3121" });
  expect(r.ok && [r.data.licenceState, r.data.homeRegion]).toEqual(["VIC", "VIC"]);
  const other = validateMember({ ...good, licenceState: "nsw", homeSuburb: "Richmond VIC 3121" });
  expect(other.ok && other.data.licenceState).toBe("NSW"); // licensed in one state, living in another
});

test("refuses a state that isn't one of the eight", () => {
  const r = validateMember({ ...good, licenceState: "XX" });
  expect(r.ok ? [] : Object.keys(r.errors)).toEqual(["licenceState"]);
});

test("reports every bad field at once", () => {
  const r = validateMember({ name: " ", phone: "12345", licenceNumber: "1-2", licenceState: "Perth", homeRegion: "Sydney" });
  expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["homeRegion", "licenceNumber", "licenceState", "name", "phone"]);
});

test("licence numbers: loose national shapes", () => {
  for (const n of ["EW123456", "123456", "A1234567890", "L0X12AB34", "QLD12345"]) expect(validateMember({ ...good, licenceNumber: n }).ok).toBe(true);
  for (const n of ["12", "ABCD!", "ABCDEFGHIJKLM1", "1234567890123"]) expect(validateMember({ ...good, licenceNumber: n }).ok).toBe(false);
});

test("rejects non-string values", () => {
  expect(validateMember({ ...good, licenceNumber: 123456 }).ok).toBe(false);
});

test("home suburb is optional, validated when present, and sets the region to its state", () => {
  expect(validateMember({ ...good, homeSuburb: "" }).ok).toBe(true);
  const bad = validateMember({ ...good, homeSuburb: "Atlantis" });
  expect(bad.ok ? [] : Object.keys(bad.errors)).toEqual(["homeSuburb"]);
  const r = validateMember({ ...good, homeRegion: "NSW", homeSuburb: "mandurah" }); // legacy plain name; the suburb wins
  expect(r.ok && [r.data.homeSuburb, r.data.homeRegion]).toEqual(["Mandurah WA 6210", "WA"]);
});
