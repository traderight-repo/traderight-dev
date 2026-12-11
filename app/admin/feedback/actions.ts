"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/access";
import { markFeedbackDone } from "@/lib/feedback";

export async function markDone(formData: FormData): Promise<void> {
  const admin = await currentUser();
  if (!admin) return;
  // markFeedbackDone re-checks the caller's admin role; "already done" needs no message, the list refreshes
  await markFeedbackDone(admin.id, String(formData.get("id")), String(formData.get("note") ?? ""));
  refresh();
}
