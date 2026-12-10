"use client";

import { useActionState } from "react";
import { SUBURBS } from "@/lib/suburbs";
import { Button, Card, Field } from "../ui";
import { saveSuburb, type SuburbState } from "./suburb-actions";

/** Options for an `<input list="suburbs">` combobox; the server checks the value with findSuburb. */
export function SuburbOptions() {
  return <datalist id="suburbs">{SUBURBS.map((s) => <option key={s.name} value={s.name} />)}</datalist>;
}

export function SuburbForm({ current }: { current?: string | null }) {
  const [state, action, pending] = useActionState(saveSuburb, {} as SuburbState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field id="homeSuburb" label="Home suburb" error={state.error}>
        <input
          id="homeSuburb" name="homeSuburb" list="suburbs" required autoComplete="off" defaultValue={state.value ?? current ?? ""}
          aria-invalid={!!state.error} aria-describedby="homeSuburb-error" className="field-input"
        />
      </Field>
      <SuburbOptions />
      <Button disabled={pending}>{pending ? "Saving…" : current ? "Change suburb" : "Save suburb"}</Button>
      <p role="status" className="text-sm text-ok">{state.saved && !state.error ? `Saved — home suburb is ${state.saved}.` : ""}</p>
    </form>
  );
}

/** One-time prompt shown instead of Discover/Map/Profile content until the member picks a suburb. */
export function SuburbPrompt() {
  return (
    <Card className="mx-auto max-w-md bg-white">
      <h1 className="text-2xl font-extrabold tracking-[-0.5px]">Set your suburb</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        We show requests near your home suburb. Others only ever see your suburb, never your address.
      </p>
      <SuburbForm />
    </Card>
  );
}
