"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/notifications";
import { safeHref } from "./format";

/** Marks one notification read (owner-scoped in lib) and opens what it points at. */
export async function openNotification(form: FormData) {
  const user = await requireLanding("/exchange");
  const id = form.get("id");
  if (typeof id === "string") await markNotificationRead(user.id, id);
  revalidatePath("/exchange", "layout");
  redirect(await safeHref(form.get("href")));
}

export async function markAllRead() {
  const user = await requireLanding("/exchange");
  await markAllNotificationsRead(user.id);
  revalidatePath("/exchange", "layout");
}
