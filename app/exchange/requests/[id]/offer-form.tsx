"use client";

import { useActionState, useRef } from "react";
import { SUBURBS } from "@/lib/suburbs";
import { Button, Field } from "../../../ui";
import { type OfferState, sendOffer } from "./actions";

const initial: OfferState = { errors: {}, values: {} };

/** "Make an offer": bottom sheet on mobile, centred modal on desktop. */
export function OfferForm({ requestId, summary, homeSuburb }: { requestId: string; summary: string; homeSuburb?: string }) {
  const [state, action, pending] = useActionState(sendOffer.bind(null, requestId), initial);
  const { errors, values } = state;
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <Button variant="amber" className="w-full text-base" onClick={() => dialog.current?.showModal()}>Make an offer</Button>
      <dialog
        ref={dialog} aria-labelledby="offer-title"
        className="mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-full overflow-y-auto rounded-t-2xl bg-white text-navy backdrop:bg-navy-deep/55 backdrop:backdrop-blur-[3px] open:animate-fade-in md:m-auto md:max-w-[420px] md:rounded-2xl"
      >
        <div className="bg-navy px-5 py-4 text-white">
          <h2 id="offer-title" className="text-[19px] font-extrabold">Make an offer</h2>
          <p className="mt-0.5 line-clamp-2 text-[13px] text-navy-muted">{summary}</p>
        </div>
        {/* key resets defaultValues after each server round-trip */}
        <form action={action} key={JSON.stringify(values)} className="flex flex-col gap-4 p-5">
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
            <input
              id="pickupSuburb" name="pickupSuburb" required list="suburb-list" autoComplete="off"
              defaultValue={values.pickupSuburb ?? homeSuburb}
              aria-invalid={!!errors.pickupSuburb} aria-describedby="pickupSuburb-error" className="field-input"
            />
            <datalist id="suburb-list">{SUBURBS.map((s) => <option key={s.name} value={s.name} />)}</datalist>
          </Field>
          <p className="text-[13px] text-muted">Payment is between you and the other member. Agree the exact pickup point in chat once your offer is accepted.</p>
          <p className="field-error" role="alert">{errors.form}</p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>Cancel</Button>
            <Button variant="amber" disabled={pending} className="flex-1">{pending ? "Sending…" : "Send offer"}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
