"use client";

import { useActionState, useState } from "react";
import { Button } from "../../../ui";
import { acceptOfferAction } from "./actions";

/** Two-step accept: accepting is final and closes every other offer. */
export function AcceptButton({ requestId, offerId, label, toThread = false }: { requestId: string; offerId: string; label: string; toThread?: boolean }) {
  const [state, action, pending] = useActionState(acceptOfferAction.bind(null, requestId, offerId, toThread), {});
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      {confirming ? (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Accept {label}? Other offers will be closed.</span>
          <Button disabled={pending} className="py-2.5">{pending ? "Accepting…" : "Confirm"}</Button>
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirming(false)} className="py-2.5">Cancel</Button>
        </form>
      ) : (
        <Button onClick={() => setConfirming(true)} className="self-start">Accept offer</Button>
      )}
      <p className="field-error" role="alert">{state.error}</p>
    </div>
  );
}
