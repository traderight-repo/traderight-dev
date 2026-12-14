"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/access";
import { createInvites, revokeInvite } from "@/lib/invites";

export type InviteState = { error?: string; done?: string };
const expired: InviteState = { error: "Your session has expired. Please sign in again." };

// each service re-checks the caller's admin role from the database
export async function createCodes(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const admin = await currentUser();
  if (!admin) return expired;
  const codes = await createInvites(admin.id, Number(formData.get("count")), String(formData.get("note") ?? ""));
  if (typeof codes === "string") return { error: codes };
  refresh();
  return { done: `Made ${codes.length} code${codes.length === 1 ? "" : "s"}: ${codes.join(", ")}` };
}

export async function revoke(formData: FormData): Promise<void> {
  const admin = await currentUser();
  if (!admin) return;
  await revokeInvite(admin.id, String(formData.get("code")));
  refresh();
}
