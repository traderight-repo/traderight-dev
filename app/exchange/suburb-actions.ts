"use server";

import { revalidatePath } from "next/cache";
import { requireLanding } from "@/lib/access";
import { setHomeSuburb } from "@/lib/exchange";
import { findSuburb } from "@/lib/suburbs";

export type SuburbState = { error?: string; saved?: string; value?: string };

export async function saveSuburb(_prev: SuburbState, formData: FormData): Promise<SuburbState> {
  const user = await requireLanding("/exchange");
  const value = String(formData.get("homeSuburb") ?? "");
  const error = await setHomeSuburb(user.id, value);
  if (error) return { error, value };
  revalidatePath("/exchange", "layout"); // top-bar suburb chip, feed and map all depend on it
  return { saved: findSuburb(value)?.label };
}
