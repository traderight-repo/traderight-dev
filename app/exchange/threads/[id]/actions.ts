"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/access";
import { cancelExchange, confirmCompletion, markThreadRead, sendMessage } from "@/lib/exchange";
import { submitReview } from "@/lib/reviews";

const EXPIRED = "Your session has expired. Please sign in again.";
export type ActionState = { error?: string | null };

/** Returns an error message, or null once saved (the refreshed page then carries the new message). */
export async function sendChatMessage(offerId: string, body: string): Promise<string | null> {
  const user = await currentUser();
  if (!user) return EXPIRED;
  const error = await sendMessage(user.id, offerId, body);
  if (!error) refresh();
  return error;
}

/** The chat saw a pushed message while visible. markThreadRead is a no-op for non-participants. */
export async function markReadAction(offerId: string): Promise<void> {
  const user = await currentUser();
  if (user) await markThreadRead(user.id, offerId);
}

// session → service → error, or refresh so the page shows the new state
async function run(write: (userId: string) => Promise<string | null>): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: EXPIRED };
  const error = await write(user.id);
  if (error) return { error };
  refresh();
  return {};
}

export async function confirmAction(offerId: string): Promise<ActionState> {
  return run((userId) => confirmCompletion(userId, offerId));
}

export async function cancelAction(offerId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return run((userId) => cancelExchange(userId, offerId, form.get("reason")));
}

export async function reviewAction(offerId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return run((userId) => submitReview(userId, offerId, { stars: form.get("stars"), comment: form.get("comment") }));
}
