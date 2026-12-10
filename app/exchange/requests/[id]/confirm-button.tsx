"use client";

import { useActionState, useState } from "react";
import { Button } from "../../../ui";

/** A button for a bound server action; with `prompt`, a two-step confirm like AcceptButton. */
export function ConfirmButton({ action: run, label, prompt }: {
  action: () => Promise<{ error?: string }>; label: string; prompt?: string;
}) {
  const [state, action, pending] = useActionState(run, {});
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      {!prompt || confirming ? (
        <form action={action} className="flex flex-wrap items-center gap-2">
          {prompt && <span className="text-sm">{prompt}</span>}
          <Button disabled={pending} className="py-2.5">{pending ? "Saving…" : prompt ? "Confirm" : label}</Button>
          {prompt && <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirming(false)} className="py-2.5">Cancel</Button>}
        </form>
      ) : (
        <Button variant="ghost" onClick={() => setConfirming(true)} className="self-start px-0 py-1 text-sm">{label}</Button>
      )}
      <p className="field-error" role="alert">{state.error}</p>
    </div>
  );
}
