"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { user } from "@/db/schema";
import { requireLanding } from "@/lib/access";
import { MAX_LICENCE_BYTES } from "@/lib/shrink-image";
import { deleteAvatar, putAvatar } from "@/lib/storage";

export type AvatarState = { error?: string; saved?: string };

/** Sets (or with intent=remove clears) the member's profile photo. Verified members only, via requireLanding. */
export async function saveAvatar(_prev: AvatarState, formData: FormData): Promise<AvatarState> {
  const me = await requireLanding("/exchange");
  let url: string | null = null;
  const remove = formData.get("intent") === "remove";
  if (!remove) {
    const photo = formData.get("photo");
    if (!(photo instanceof File) || !photo.size) return { error: "Choose a photo." };
    if (photo.size > MAX_LICENCE_BYTES) return { error: "That photo is over 4 MB. Try a smaller photo." };
    try {
      url = await putAvatar(me.id, await photo.arrayBuffer());
    } catch (e) {
      console.error("saveAvatar upload failed", e);
      return { error: "Couldn't upload your photo. Please try again." };
    }
    if (!url) return { error: "Try a JPEG or PNG photo." };
  }

  // read the old URL from the DB, not the session, which may be cached
  const [prev] = await db.select({ image: user.image }).from(user).where(eq(user.id, me.id));
  await db.update(user).set({ image: url }).where(eq(user.id, me.id));
  if (prev?.image?.includes("/avatars/")) await deleteAvatar(prev.image).catch((e) => console.error("old avatar not deleted", e));
  revalidatePath("/exchange", "layout");
  return { saved: remove ? "Photo removed." : "Photo updated." };
}
