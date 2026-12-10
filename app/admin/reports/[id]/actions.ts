"use server";

import { redirect } from "next/navigation";
import { currentUser } from "@/lib/access";
import { resolveReport } from "@/lib/moderation";

export type ResolveState = { error?: string };

export async function resolve(_prev: ResolveState, formData: FormData): Promise<ResolveState> {
  const admin = await currentUser();
  if (!admin) return { error: "Your session has expired. Please sign in again." };
  const action = String(formData.get("action")) as "hide" | "dismiss"; // validated by resolveReport
  // resolveReport re-checks the caller's admin role from the database and writes the audit row
  const reportId = String(formData.get("reportId"));
  const error = await resolveReport(admin.id, reportId, action, String(formData.get("note") ?? ""));
  if (error) return { error };
  // the form disappears once resolved, so confirm with a toast on the reloaded page
  redirect(`/admin/reports/${reportId}?toast=${action === "hide" ? "Hidden.+The+report+is+resolved." : "Dismissed."}`);
}
