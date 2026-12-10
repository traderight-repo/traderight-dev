"use client";

import { useActionState, useState } from "react";
import { Button } from "../../../ui";
import { type ActionState, reviewAction } from "./actions";

/** Stars 1–5 as a real radio group (keyboard arrows work), plus an optional comment. */
export function ReviewForm({ offerId, otherName }: { offerId: string; otherName: string }) {
  const [state, action, pending] = useActionState(reviewAction.bind(null, offerId), {} as ActionState);
  const [stars, setStars] = useState(0);

  return (
    <form action={action} className="flex flex-col gap-3">
      <fieldset>
        <legend className="field-label mb-1.5">Rate {otherName}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`cursor-pointer rounded-md px-1 text-[30px] leading-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-navy ${n <= stars ? "text-amber" : "text-line"}`}>
              <input type="radio" name="stars" value={n} checked={stars === n} className="sr-only" onChange={() => setStars(n)} />
              <span aria-hidden>★</span>
              <span className="sr-only">{n} {n === 1 ? "star" : "stars"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-comment" className="field-label">Comment (optional)</label>
      <textarea id="review-comment" name="comment" rows={3} maxLength={500} placeholder="How was the item and the handover?"
        aria-describedby="review-error" className="field-input -mt-2 text-sm" />
      <p id="review-error" className="field-error" role="alert">{state.error}</p>
      <Button disabled={pending || !stars} className="self-start py-2.5">{pending ? "Submitting…" : "Submit review"}</Button>
    </form>
  );
}
