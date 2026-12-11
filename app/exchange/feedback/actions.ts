"use server";

import { currentUser } from "@/lib/access";
import { submitFeedback } from "@/lib/feedback";

export type FeedbackState = { error?: string; sent?: boolean; message?: string };

export async function sendFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const member = await currentUser();
  if (!member) return { error: "Your session has expired. Please sign in again." };
  const message = String(formData.get("message") ?? "");
  // submitFeedback re-checks the member is verified from the database
  const error = await submitFeedback(member.id, { message, path: formData.get("from") });
  return error ? { error, message } : { sent: true };
}
