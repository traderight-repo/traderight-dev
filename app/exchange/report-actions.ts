"use server";

import { currentUser } from "@/lib/access";
import { reportContent } from "@/lib/moderation";

/** Returns an error message, or null once the report is filed. All checks live in reportContent. */
export async function reportAction(targetType: string, targetId: string, reason: string): Promise<string | null> {
  const user = await currentUser();
  if (!user) return "Your session has expired. Please sign in again.";
  return reportContent(user.id, { targetType, targetId, reason });
}
