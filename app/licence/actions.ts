"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { submitLicence } from "@/lib/verification";

export type UploadState = { error?: string };

export async function uploadLicence(_prev: UploadState, formData: FormData): Promise<UploadState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "Your session has expired. Please sign in again." };
  const file = formData.get("licence");
  if (!(file instanceof File)) return { error: "Choose a photo of your licence." };
  const error = await submitLicence(session.user.id, file);
  if (error) return { error };
  redirect("/licence?uploaded=1"); // page shows the back button with a 5 s countdown
}
