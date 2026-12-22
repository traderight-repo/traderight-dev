"use client";

import { useActionState, useRef, useState } from "react";
import { Button, Card, Field } from "../ui";
import { saveSuburb, type SuburbState } from "./suburb-actions";

/**
 * `<input list>` combobox over every Australian locality: the datalist holds ~10 server matches for what's typed
 * (/api/suburbs), and the server checks the submitted label with findSuburb.
 */
export function SuburbInput({ id, defaultValue, error }: { id: string; defaultValue?: string; error?: string }) {
  const [options, setOptions] = useState<string[]>([]);
  const latest = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const search = (q: string) => {
    latest.current = q;
    clearTimeout(timer.current); // one lookup once typing pauses, not one per keystroke
    if (q.trim().length < 2) return setOptions([]);
    timer.current = setTimeout(async () => {
      const res = await fetch(`/api/suburbs?q=${encodeURIComponent(q)}`).catch(() => null);
      const labels = res?.ok ? ((await res.json()) as string[]) : [];
      if (latest.current === q) setOptions(labels); // drop replies that arrive after a newer keystroke
    }, 200);
  };
  return (
    <>
      <input
        id={id} name={id} list={`${id}-options`} required autoComplete="off" defaultValue={defaultValue}
        placeholder="Suburb or postcode" onChange={(e) => search(e.target.value)}
        aria-invalid={!!error} aria-describedby={`${id}-error`} className="field-input"
      />
      <datalist id={`${id}-options`}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}

export function SuburbForm({ current }: { current?: string | null }) {
  const [state, action, pending] = useActionState(saveSuburb, {} as SuburbState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field id="homeSuburb" label="Home suburb" error={state.error}>
        <SuburbInput id="homeSuburb" defaultValue={state.value ?? current ?? ""} error={state.error} />
      </Field>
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
