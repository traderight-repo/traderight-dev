import { STATES, type State } from "@/lib/states";
import { findSuburb } from "@/lib/suburbs";

// Member-field rules shared by the sign-up hook (trust boundary) and the register form (UX).
const isState = (v: string): v is State => (STATES as readonly string[]).includes(v);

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

  // optional until every sign-up path sends it; the canonical label is returned, and its state is the home region
  const suburb = input.homeSuburb == null || input.homeSuburb === "" ? null : findSuburb(input.homeSuburb);
  if (suburb === undefined) errors.homeSuburb = "Choose your suburb from the list.";

  const homeRegion = suburb?.state ?? str(input.homeRegion).toUpperCase();
  if (!isState(homeRegion)) errors.homeRegion = "Choose your home suburb.";

  // shortcut: loose national shape (1–3 letters + 4–10 digits, or 4–12 alphanumerics); per-state formats are unconfirmed, tighten state by state once checked
  const licenceNumber = str(input.licenceNumber).toUpperCase().replace(/[\s-]/g, "");
  if (!/^([A-Z]{0,3}\d{4,10}|[A-Z0-9]{4,12})$/.test(licenceNumber)) errors.licenceNumber = "Enter your electrical licence number, e.g. EW123456.";

  // blank means the home suburb's state; a blank with no valid suburb is already reported as homeRegion
  const licenceState = str(input.licenceState).toUpperCase() || homeRegion;
  if (str(input.licenceState) && !isState(licenceState)) errors.licenceState = "Choose the state or territory you're licensed in.";

  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, data: { name, phone, licenceNumber, licenceState, homeRegion, ...(suburb && { homeSuburb: suburb.label }) } };
}
