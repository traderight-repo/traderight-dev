"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { createRequest, requireActiveMember } from "@/lib/exchange";
import { deleteRequestPhoto, putRequestPhoto } from "@/lib/storage";

type FieldName = "category" | "partNumber" | "quantity" | "description" | "photo" | "form";
export type PostState = { errors: Partial<Record<FieldName, string>>; values: Record<string, string>; needsSuburb?: boolean };

// createRequest returns one message; route it to the field it's about
const fieldFor = (error: string): FieldName =>
  error.startsWith("Choose a category") ? "category"
  : error.startsWith("Describe") ? "description"
  : error.startsWith("Part number") ? "partNumber"
  : error.startsWith("Quantity") ? "quantity"
  : error.includes("photo") ? "photo"
  : "form";

export async function postRequest(_prev: PostState, formData: FormData): Promise<PostState> {
  const get = (f: string) => String(formData.get(f) ?? "");
  const values = { category: get("category"), partNumber: get("partNumber"), quantity: get("quantity"), description: get("description") };
  let result;
  try {
    result = await save(formData, values);
  } catch (e) {
    console.error("postRequest failed", e);
    return { errors: { form: "Couldn't post your request. Please try again." }, values };
  }
  if ("errors" in result) return result;
  redirect(`/exchange/requests/${result.id}?toast=Request+posted`);
}

async function save(formData: FormData, values: { category: string; partNumber: string; quantity: string; description: string }): Promise<PostState | { id: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { errors: { form: "Your session has expired. Please sign in again." }, values };

  const id = crypto.randomUUID();
  const photo = formData.get("photo");
  let photoUrl: string | null = null;
  if (photo instanceof File && photo.size) {
    // check before uploading, so unverified accounts can't put files on the public store
    const notActive = await requireActiveMember(session.user.id);
    if (notActive) return { errors: { form: notActive }, values };
    photoUrl = await putRequestPhoto(id, await photo.arrayBuffer());
    if (!photoUrl) return { errors: { photo: "Try a JPEG or PNG photo." }, values };
  }

  const result = await createRequest(session.user.id, { ...values, photoUrl, id });
  if ("error" in result) {
    if (photoUrl) await deleteRequestPhoto(photoUrl);
    return { errors: { [fieldFor(result.error)]: result.error }, values, needsSuburb: result.error === "Set your suburb first." };
  }
  return { id: result.id };
}
