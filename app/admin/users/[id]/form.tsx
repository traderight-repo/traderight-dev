"use client";

import { useActionState } from "react";
import { review, setExpiry, type ReviewState } from "./actions";

const btn = "rounded-card px-4 py-3 font-bold text-white disabled:opacity-50";

export function ReviewForm({ userId, status, hasOpen }: { userId: string; status: string; hasOpen: boolean }) {
  const [state, action, pending] = useActionState(review, {} as ReviewState);
  const canReview = status === "pending" && hasOpen;

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="status" value={status} />
      {canReview && (
        <>
          <label htmlFor="licenceExpiresAt" className="text-sm font-semibold">Licence expiry date (from the photo; required to approve)</label>
          <input id="licenceExpiresAt" name="licenceExpiresAt" type="date" defaultValue={state.values?.licenceExpiresAt} className="field-input w-48" aria-describedby="review-status" />
        </>
      )}
      {status !== "suspended" && (
        <>
          <label htmlFor="reason" className="text-sm font-semibold">Reason (required to decline or suspend; the member sees it)</label>
          <textarea id="reason" name="reason" rows={3} defaultValue={state.values?.reason} className="field-input" aria-describedby="review-status" />
        </>
      )}
      <p id="review-status" role="status" aria-live="polite" className={state.error ? "field-error" : "text-sm text-ok"}>
        {state.error ?? state.done ?? ""}
      </p>
      <div className="flex flex-wrap gap-2">
        {canReview && <button name="action" value="approve" disabled={pending} className={`${btn} bg-ok`}>Approve</button>}
        {canReview && <button name="action" value="decline" disabled={pending} className={`${btn} bg-red-700`}>Decline</button>}
        {status !== "suspended" && <button name="action" value="suspend" disabled={pending} className={`${btn} bg-navy`}>Suspend</button>}
        {status === "suspended" && <button name="action" value="restore" disabled={pending} className={`${btn} bg-navy`}>Restore</button>}
      </div>
    </form>
  );
}

/** For a verified member: record or correct their licence expiry (members approved before expiry was kept have none). */
export function ExpiryForm({ userId, current }: { userId: string; current: string | null }) {
  const [state, action, pending] = useActionState(setExpiry, {} as ReviewState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />
      <label htmlFor="expiry" className="text-sm font-semibold">
        Licence expiry date{current ? "" : " (not recorded: check the state licence register or ask the member)"}
      </label>
      <div className="flex flex-wrap gap-2">
        <input id="expiry" name="licenceExpiresAt" type="date" required defaultValue={state.values?.licenceExpiresAt ?? current ?? undefined} className="field-input w-48" aria-describedby="expiry-status" />
        <button disabled={pending} className={`${btn} bg-navy`}>Save expiry</button>
      </div>
      <p id="expiry-status" role="status" aria-live="polite" className={state.error ? "field-error" : "text-sm text-ok"}>
        {state.error ?? state.done ?? ""}
      </p>
    </form>
  );
}
