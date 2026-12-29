"use client";

import { useActionState, useRef, useState, type KeyboardEvent } from "react";
import { Button, Card, Field } from "../ui";
import { saveSuburb, type SuburbState } from "./suburb-actions";

/**
 * ARIA combobox over every Australian locality: the list holds ~10 server matches for what's typed (/api/suburbs),
 * and the server checks the submitted label with findSuburb. Not a native <datalist>: browsers (iOS Safari, Chrome)
 * don't reliably show options swapped in after typing.
 */
export function SuburbInput({ id, defaultValue, error }: { id: string; defaultValue?: string; error?: string }) {
  const [options, setOptions] = useState<string[] | null>(null); // null = list closed
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const listId = `${id}-options`;
  const close = () => { setOptions(null); setActive(-1); };
  const search = (q: string) => {
    latest.current = q;
    clearTimeout(timer.current); // one lookup once typing pauses, not one per keystroke
    if (q.trim().length < 2) return close();
    timer.current = setTimeout(async () => {
      const res = await fetch(`/api/suburbs?q=${encodeURIComponent(q)}`).catch(() => null);
      const labels = res?.ok ? ((await res.json()) as string[]) : [];
      if (latest.current === q) { setOptions(labels); setActive(-1); } // drop replies that arrive after a newer keystroke
    }, 200);
  };
  const pick = (label: string) => {
    if (input.current) input.current.value = label;
    latest.current = label;
    close();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!options?.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + options.length) % options.length);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault(); // pick, don't submit the form
      pick(options[active]);
    } else if (e.key === "Escape") {
      close();
    }
  };
  const open = options !== null;
  return (
    <div className="relative">
      <input
        ref={input} id={id} name={id} required autoComplete="off" defaultValue={defaultValue}
        placeholder="Suburb or postcode" onChange={(e) => search(e.target.value)} onKeyDown={onKeyDown} onBlur={close}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={!!error} aria-describedby={`${id}-error`} className="field-input w-full"
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-control bg-card py-1 shadow-pop">
          {options.length === 0 ? (
            <li className="flex min-h-11 items-center px-3 text-sm text-muted">No matching suburb</li>
          ) : options.map((o, i) => (
            <li
              key={o} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }} // mousedown + preventDefault: blur would close the list first
              onMouseEnter={() => setActive(i)}
              className={`flex min-h-11 cursor-pointer items-center px-3 text-[15px] ${i === active ? "bg-surface-hover" : ""}`}
            >{o}</li>
          ))}
        </ul>
      )}
    </div>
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
      <p role="status" className="text-sm text-ok-strong">{state.saved && !state.error ? `Saved — home suburb is ${state.saved}.` : ""}</p>
    </form>
  );
}

/** One-time prompt shown instead of Discover/Map/Profile content until the member picks a suburb. */
export function SuburbPrompt() {
  return (
    <Card className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold">Set your suburb</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        We show requests near your home suburb. Others only ever see your suburb, never your address.
      </p>
      <SuburbForm />
    </Card>
  );
}
