import { findSuburb } from "@/lib/suburbs";

// Member-field rules shared by the sign-up hook (trust boundary) and the register form (UX).
export const HOME_REGIONS = [
  "Perth Central",
  "Perth North",
  "Perth South",
  "Perth East",
  "Perth Hills",
  "Peel",
] as const;

export type MemberFields = {
  name: string;
  phone: string;
  licenceNumber: string;
  licenceState: string;
  homeRegion: string;
  homeSuburb?: string;
};

export type FieldErrors = Partial<Record<keyof MemberFields | "email" | "password" | "form", string>>;

export function validateMember(
  input: Partial<Record<keyof MemberFields, unknown>>,
): { ok: true; data: MemberFields } | { ok: false; errors: FieldErrors } {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const errors: FieldErrors = {};

  const name = str(input.name);
  if (name.length < 2) errors.name = "Enter your full name.";

  // AU numbers: strip formatting, +61 → 0, then 10 digits starting 02/03/04/07/08
  const phone = str(input.phone).replace(/[\s()-]/g, "").replace(/^\+61/, "0");
  if (!/^0[2-478]\d{8}$/.test(phone)) errors.phone = "Enter an Australian phone number, e.g. 0412 345 678.";

  // shortcut: loose WA licence shape (optional 1–3 letter prefix + 4–8 digits), tighten once Building and Energy format is confirmed
  const licenceNumber = str(input.licenceNumber).toUpperCase().replace(/[\s-]/g, "");
  if (!/^[A-Z]{0,3}\d{4,8}$/.test(licenceNumber)) errors.licenceNumber = "Enter your WA electrical licence number, e.g. EW123456.";

  const licenceState = str(input.licenceState).toUpperCase() || "WA";
  if (licenceState !== "WA") errors.licenceState = "The pilot is open to WA-licensed electricians only.";

  // optional until every sign-up path sends it; canonical name returned, and it implies the region when none is given
  const suburb = input.homeSuburb == null || input.homeSuburb === "" ? null : findSuburb(input.homeSuburb);
  if (suburb === undefined) errors.homeSuburb = "Choose your suburb from the list.";

  const homeRegion = str(input.homeRegion) || suburb?.region || "";
  if (!(HOME_REGIONS as readonly string[]).includes(homeRegion)) errors.homeRegion = "Choose your home region.";

  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, data: { name, phone, licenceNumber, licenceState, homeRegion, ...(suburb && { homeSuburb: suburb.name }) } };
}
