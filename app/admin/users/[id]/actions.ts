"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/access";
import { reviewMember, setLicenceExpiry, type AdminAction } from "@/lib/admin";

// values: what the admin typed, returned on error so the form's post-action reset puts it back
export type ReviewState = { error?: string; done?: string; values?: { reason?: string; licenceExpiresAt?: string } };

export async function review(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const admin = await currentUser();
  if (!admin) return { error: "Your session has expired. Please sign in again." };
  const action = String(formData.get("action")) as AdminAction; // validated by reviewMember
  const reason = String(formData.get("reason") ?? ""), licenceExpiresAt = String(formData.get("licenceExpiresAt") ?? "");
  // reviewMember re-checks the caller's admin role from the database; status is what the admin's page showed
  const error = await reviewMember(
    admin.id, String(formData.get("userId")), action, reason, licenceExpiresAt, String(formData.get("status") ?? "") || undefined,
  );
  if (error) return { error, values: { reason, licenceExpiresAt } };
  refresh();
  return { done: `Done: ${action}.` };
}

export async function setExpiry(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const admin = await currentUser();
  if (!admin) return { error: "Your session has expired. Please sign in again." };
  // setLicenceExpiry re-checks the caller's admin role from the database
  const licenceExpiresAt = String(formData.get("licenceExpiresAt") ?? "");
  const error = await setLicenceExpiry(admin.id, String(formData.get("userId")), licenceExpiresAt);
  if (error) return { error, values: { licenceExpiresAt } };
  refresh();
  return { done: "Licence expiry saved." };
}
