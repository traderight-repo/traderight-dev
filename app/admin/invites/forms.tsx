"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "../../ui";
import { createCodes, inviteSelected, type InviteState } from "./actions";

function Status({ state }: { state: InviteState }) {
  return (
    <p role="status" aria-live="polite" className={state.error ? "field-error" : "text-sm text-ok [overflow-wrap:anywhere]"}>
      {state.error ?? state.done ?? ""}
    </p>
  );
}

export function CreateCodesForm() {
  const [state, action, pending] = useActionState(createCodes, {} as InviteState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          How many
          <input name="count" type="number" min={1} max={50} defaultValue={1} required className="field-input w-24" />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-sm font-semibold">
          Note (who they&apos;re for)
          <input name="note" maxLength={200} className="field-input" />
        </label>
        <Button disabled={pending}>{pending ? "Making…" : "Make codes"}</Button>
      </div>
      <Status state={state} />
    </form>
  );
}

/** Wraps the waitlist table so its checkboxes submit together. */
export function InviteSelectedForm({ children }: { children: ReactNode }) {
  const [state, action, pending] = useActionState(inviteSelected, {} as InviteState);
  return (
    <form action={action} className="flex flex-col gap-3">
      {children}
      <Status state={state} />
      <div><Button disabled={pending}>{pending ? "Inviting…" : "Invite selected"}</Button></div>
    </form>
  );
}
