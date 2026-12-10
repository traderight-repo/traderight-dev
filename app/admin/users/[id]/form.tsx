"use client";

import { useActionState } from "react";
import { review, type ReviewState } from "./actions";

const btn = "rounded-card px-4 py-3 font-bold text-white disabled:opacity-50";

export function ReviewForm({ userId, status, hasOpen }: { userId: string; status: string; hasOpen: boolean }) {
  const [state, action, pending] = useActionState(review, {} as ReviewState);
  const canReview = status === "pending" && hasOpen;

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />
      {status !== "suspended" && (
        <>
          <label htmlFor="reason" className="text-sm font-semibold">Reason (required to decline or suspend; the member sees it)</label>
          <textarea id="reason" name="reason" rows={3} className="field-input" aria-describedby="review-status" />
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
