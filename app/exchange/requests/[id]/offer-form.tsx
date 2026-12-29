"use client";

import { useActionState } from "react";
import { Button, Card, Field } from "../../../ui";
import { SuburbInput } from "../../suburb-form";
import { type OfferState, sendOffer } from "./actions";

const initial: OfferState = { errors: {}, values: {} };

/** "Make an offer": a composer card under the post; Discover's "Make offer" links straight to #offer. */
export function OfferForm({ requestId, homeSuburb }: { requestId: string; homeSuburb?: string }) {
  const [state, action, pending] = useActionState(sendOffer.bind(null, requestId), initial);
  const { errors, values } = state;

  return (
    <Card id="offer" className="scroll-mt-28">
      <h2 id="offer-title" className="text-lg font-bold">Make an offer</h2>
      <p className="mt-0.5 mb-4 text-[13px] text-muted">Only the buyer sees your offer.</p>
      {/* key resets defaultValues after each server round-trip */}
      <form action={action} key={JSON.stringify(values)} aria-labelledby="offer-title" className="flex flex-col gap-4">
        <Field id="price" label="Your price (AUD)" error={errors.price}>
          <input
            id="price" name="price" required inputMode="decimal" placeholder="45" defaultValue={values.price}
            aria-invalid={!!errors.price} aria-describedby="price-error" className="field-input font-mono text-base font-semibold"
          />
        </Field>
        <Field id="details" label="What you're offering" error={errors.details}>
          <textarea
            id="details" name="details" required minLength={2} maxLength={500} rows={3} defaultValue={values.details}
            placeholder="e.g. Sealed 100m roll, can do 60m offcut"
            aria-invalid={!!errors.details} aria-describedby="details-error" className="field-input"
          />
        </Field>
        <Field id="pickupSuburb" label="Pickup suburb" error={errors.pickupSuburb}>
          <SuburbInput id="pickupSuburb" defaultValue={values.pickupSuburb ?? homeSuburb} error={errors.pickupSuburb} />
        </Field>
        <p className="text-[13px] text-muted">Payment is between you and the other member. Agree the exact pickup point in chat once your offer is accepted.</p>
        <p className="field-error" role="alert">{errors.form}</p>
        <Button disabled={pending} className="text-base">{pending ? "Sending…" : "Send offer"}</Button>
      </form>
    </Card>
  );
}
