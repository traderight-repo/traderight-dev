"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/access";
import { auth } from "@/lib/auth";
import { acceptOffer, closeRequest, makeOffer, reopenRequest } from "@/lib/exchange";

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

/** `toThread`: accepted from the offer's chat, so land back on it. */
export async function acceptOfferAction(requestId: string, offerId: string, toThread: boolean): Promise<{ error?: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: EXPIRED };
  const error = await acceptOffer(session.user.id, offerId);
  if (error) return { error };
  redirect(toThread ? `/exchange/threads/${offerId}` : `/exchange/requests/${requestId}?toast=Offer+accepted`);
}

export async function closeRequestAction(requestId: string): Promise<{ error?: string }> {
  const user = await currentUser();
  if (!user) return { error: EXPIRED };
  const error = await closeRequest(user.id, requestId);
  if (error) return { error };
  redirect(`/exchange/requests/${requestId}?toast=Request+closed`);
}

export async function reopenRequestAction(requestId: string): Promise<{ error?: string }> {
  const user = await currentUser();
  if (!user) return { error: EXPIRED };
  const error = await reopenRequest(user.id, requestId);
  if (error) return { error };
  redirect(`/exchange/requests/${requestId}?toast=Request+reopened`);
}
