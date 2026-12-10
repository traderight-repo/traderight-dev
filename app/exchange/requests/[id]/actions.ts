"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { acceptOffer, makeOffer } from "@/lib/exchange";

type FieldName = "price" | "details" | "pickupSuburb" | "form";
export type OfferState = { errors: Partial<Record<FieldName, string>>; values: Record<string, string> };

const EXPIRED = "Your session has expired. Please sign in again.";

// makeOffer returns one message; route it to the field it's about
const fieldFor = (error: string): FieldName =>
  error.startsWith("Enter a price") ? "price"
  : error.startsWith("Describe the item") ? "details"
  : error.startsWith("Enter the pickup suburb") ? "pickupSuburb"
  : "form";

export async function sendOffer(requestId: string, _prev: OfferState, formData: FormData): Promise<OfferState> {
  const get = (f: string) => String(formData.get(f) ?? "");
  const values = { price: get("price"), details: get("details"), pickupSuburb: get("pickupSuburb") };
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { errors: { form: EXPIRED }, values };
  const error = await makeOffer(session.user.id, requestId, values);
  if (error) return { errors: { [fieldFor(error)]: error }, values };
  redirect(`/exchange/requests/${requestId}?toast=Offer+sent`);
}

export async function acceptOfferAction(requestId: string, offerId: string): Promise<{ error?: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: EXPIRED };
  const error = await acceptOffer(session.user.id, offerId);
  if (error) return { error };
  redirect(`/exchange/requests/${requestId}?toast=Offer+accepted`);
}
