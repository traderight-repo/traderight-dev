"use client";

import { useActionState } from "react";
import { Button, Field } from "../../ui";
import { sendFeedback, type FeedbackState } from "./actions";

export function FeedbackForm({ from, max }: { from: string; max: number }) {
  const [state, action, pending] = useActionState(sendFeedback, {} as FeedbackState);
  if (state.sent) {
    return <p role="status" className="rounded-card border border-line bg-card p-5">Thanks! We read every message during the pilot.</p>;
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="from" value={from} />
      <Field id="message" label="What's working, what's broken, what's missing?" error={state.error}>
        <textarea
          id="message" name="message" rows={6} required minLength={5} maxLength={max} defaultValue={state.message}
          aria-invalid={!!state.error} aria-describedby="message-error" className="field-input"
        />
      </Field>
      <div><Button disabled={pending}>{pending ? "Sending…" : "Send feedback"}</Button></div>
    </form>
  );
}
