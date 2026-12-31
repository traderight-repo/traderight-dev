"use server";

import { revalidatePath } from "next/cache";
import { requireLanding } from "@/lib/access";
import { dismissOnboarding } from "@/lib/onboarding";

export async function hideOnboarding() {
  const user = await requireLanding("/exchange");
  await dismissOnboarding(user.id);
  revalidatePath("/exchange");
}
