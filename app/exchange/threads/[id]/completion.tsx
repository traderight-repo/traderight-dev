"use client";

import { useActionState, useState } from "react";
import { Button } from "../../../ui";
import { type ActionState, cancelAction, confirmAction } from "./actions";

/** While accepted: confirm it happened, or say it didn't go ahead (two-step, optional reason). */
export function Completion({ offerId, confirmed }: { offerId: string; confirmed: boolean }) {
  const [confirmState, confirm, confirming] = useActionState(confirmAction.bind(null, offerId), {} as ActionState);
  const [cancelState, cancel, cancelling] = useActionState(cancelAction.bind(null, offerId), {} as ActionState);
  const [asking, setAsking] = useState(false);
  const error = confirmState.error ?? cancelState.error;

  return (
    <div className="flex flex-col gap-2">
      {asking ? (
        <form action={cancel} className="flex flex-col gap-2">
          <label htmlFor="cancel-reason" className="text-sm font-semibold">Didn&apos;t go ahead? This ends the exchange and the chat. <span className="font-normal text-muted">Reason (optional)</span></label>
          <textarea id="cancel-reason" name="reason" rows={2} maxLength={500} className="field-input text-sm" />
          <div className="flex flex-wrap gap-2">
            <Button disabled={cancelling} className="py-2.5">{cancelling ? "Saving…" : "Confirm it didn't go ahead"}</Button>
            <Button type="button" variant="ghost" disabled={cancelling} onClick={() => setAsking(false)} className="py-2.5">Keep the exchange</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!confirmed && (
            <form action={confirm}>
              {/* green, as in the prototype; Button's variants would clash with bg-ok */}
              <button disabled={confirming} className="rounded-card bg-ok px-4 py-2.5 font-bold text-white hover:brightness-95 disabled:opacity-50">
                {confirming ? "Confirming…" : "Confirm completed"}
              </button>
            </form>
          )}
          <Button type="button" variant="ghost" onClick={() => setAsking(true)} className="py-2.5 text-sm">Didn&apos;t go ahead</Button>
        </div>
      )}
      <p className="field-error" role="alert">{error}</p>
    </div>
  );
}
