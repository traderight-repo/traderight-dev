"use client";

import { useActionState } from "react";
import { review, type ReviewState } from "./actions";

const btn = "rounded px-4 py-2 font-medium text-white disabled:opacity-50";

export function ReviewForm({ userId, status, hasOpen }: { userId: string; status: string; hasOpen: boolean }) {
  const [state, action, pending] = useActionState(review, {} as ReviewState);
  const canReview = status === "pending" && hasOpen;

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />
      {status !== "suspended" && (
        <>
          <label htmlFor="reason" className="text-sm font-medium">Reason (required to decline or suspend; the member sees it)</label>
          <textarea id="reason" name="reason" rows={3} className="rounded border px-3 py-2" aria-describedby="review-status" />
        </>
      )}
      <p id="review-status" role="status" aria-live="polite" className={state.error ? "text-sm text-red-600" : "text-sm text-green-700"}>
        {state.error ?? state.done ?? ""}
      </p>
      <div className="flex flex-wrap gap-2">
        {canReview && <button name="action" value="approve" disabled={pending} className={`${btn} bg-green-700`}>Approve</button>}
        {canReview && <button name="action" value="decline" disabled={pending} className={`${btn} bg-red-700`}>Decline</button>}
        {status !== "suspended" && <button name="action" value="suspend" disabled={pending} className={`${btn} bg-zinc-800`}>Suspend</button>}
        {status === "suspended" && <button name="action" value="restore" disabled={pending} className={`${btn} bg-zinc-800`}>Restore</button>}
      </div>
    </form>
  );
}
