"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/access";
import { reviewMember, setLicenceExpiry, type AdminAction } from "@/lib/admin";

export type ReviewState = { error?: string; done?: string };

export async function review(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const admin = await currentUser();
  if (!admin) return { error: "Your session has expired. Please sign in again." };
  const action = String(formData.get("action")) as AdminAction; // validated by reviewMember
  // reviewMember re-checks the caller's admin role from the database
  const error = await reviewMember(
    admin.id, String(formData.get("userId")), action, String(formData.get("reason") ?? ""), String(formData.get("licenceExpiresAt") ?? ""),
  );
  if (error) return { error };
  refresh();
  return { done: `Done: ${action}.` };
}

export async function setExpiry(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const admin = await currentUser();
  if (!admin) return { error: "Your session has expired. Please sign in again." };
  // setLicenceExpiry re-checks the caller's admin role from the database
  const error = await setLicenceExpiry(admin.id, String(formData.get("userId")), String(formData.get("licenceExpiresAt") ?? ""));
  if (error) return { error };
  refresh();
  return { done: "Licence expiry saved." };
}
