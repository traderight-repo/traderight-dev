"use server";

import { APIError } from "better-auth/api";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { sendWelcomeEmail } from "@/lib/email";
import { inBackground } from "@/lib/notifications";
import { checkInvite } from "@/lib/invites";
import { type FieldErrors, validateMember } from "@/lib/member";
import { TERMS_VERSION } from "@/lib/terms";

export type RegisterState = { errors: FieldErrors & { terms?: string }; values: Record<string, string> };

const FIELDS = ["name", "email", "password", "phone", "licenceNumber", "licenceState", "homeSuburb", "inviteCode"] as const;

export async function register(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const input = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const { password, ...values } = input; // never echo the password back

  // all field errors at once for the form; the auth hook re-checks as the real guard
  const v = validateMember(input);
  const errors: RegisterState["errors"] = v.ok ? {} : { ...v.errors };
  // the region comes from the suburb, so a region error means no suburb was picked
  if (errors.homeRegion) {
    errors.homeSuburb ??= "Choose your suburb from the list.";
    delete errors.homeRegion;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) errors.email = "Enter a valid email address.";
  if (password.length < 8 || password.length > 128) errors.password = "Use 8–128 characters.";
  if (formData.get("terms") !== "on") errors.terms = "Agree to the terms and privacy policy to join.";
  const inviteError = input.inviteCode.trim() && await checkInvite(input.inviteCode);
  if (inviteError) errors.form = inviteError;
  if (Object.keys(errors).length || !v.ok) return { errors, values };

  try {
    const { user } = await auth.api.signUpEmail({
      body: { ...v.data, email: input.email.trim(), password, inviteCode: input.inviteCode, termsVersion: TERMS_VERSION },
    });
    inBackground(sendWelcomeEmail(user)); // after the response; never throws
  } catch (e) {
    // a sign-up with the same code that got in first trips the unique index; say so rather than a generic error
    const usedNow = input.inviteCode.trim() && await checkInvite(input.inviteCode);
    if (usedNow) return { errors: { form: usedNow }, values };
    if (!(e instanceof APIError)) throw e;
    const code = String(e.body?.code ?? "");
    if (code === "LICENCE_TAKEN") return { errors: { licenceNumber: e.message }, values };
    if (code.startsWith("USER_ALREADY_EXISTS")) return { errors: { email: "An account with this email already exists." }, values };
    return { errors: { form: e.message || "Could not create your account. Please try again." }, values };
  }
  redirect("/exchange"); // the onboarding card on Discover asks for the licence
}
