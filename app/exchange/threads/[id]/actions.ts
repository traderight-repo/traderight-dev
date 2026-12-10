"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/access";
import { sendMessage } from "@/lib/exchange";

/** Returns an error message, or null once saved (the refreshed page then carries the new message). */
export async function sendChatMessage(offerId: string, body: string): Promise<string | null> {
  const user = await currentUser();
  if (!user) return "Your session has expired. Please sign in again.";
  const error = await sendMessage(user.id, offerId, body);
  if (!error) refresh();
  return error;
}
