"use client";

import { useActionState, useId, useRef } from "react";
import type { ReportTarget } from "@/lib/moderation";
import { reportAction } from "../exchange/report-actions";
import { Button, Field } from ".";
import { Toast } from "./toast";

/** Small "Report" text button: opens a dialog asking for a reason, then confirms with a toast. */
export function Report({ type, id, what, label = "Report" }: { type: ReportTarget; id: string; what: string; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [state, action, pending] = useActionState(async (_prev: { error?: string | null; done?: boolean }, form: FormData): Promise<{ error?: string | null; done?: boolean }> => {
    const error = await reportAction(type, id, String(form.get("reason") ?? ""));
    if (!error) dialog.current?.close();
    return { error, done: !error };
  }, {});

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} aria-label={label === "Report" ? `Report ${what}` : undefined}
        className="inline-flex min-h-11 items-center text-xs font-semibold text-muted underline underline-offset-2 hover:text-navy">
        {label}
      </button>
      <dialog
        ref={dialog} aria-labelledby={`${uid}-title`}
        className="mx-0 mt-auto mb-0 w-full max-w-full rounded-t-2xl bg-white text-navy backdrop:bg-navy-deep/55 backdrop:backdrop-blur-[3px] open:animate-fade-in md:m-auto md:max-w-[420px] md:rounded-2xl"
      >
        <div className="bg-navy px-5 py-4 text-white">
          <h2 id={`${uid}-title`} className="text-[19px] font-extrabold">Report {what}</h2>
          <p className="mt-0.5 text-[13px] text-navy-muted">An admin reviews every report. The member isn&apos;t told who reported them.</p>
        </div>
        <form action={action} className="flex flex-col gap-4 p-5">
          <Field id={`${uid}-reason`} label="What's wrong?" error={state.error}>
            <textarea
              id={`${uid}-reason`} name="reason" required minLength={5} maxLength={500} rows={4}
              aria-invalid={!!state.error} aria-describedby={`${uid}-reason-error`} className="field-input"
            />
          </Field>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>Cancel</Button>
            <Button disabled={pending} className="flex-1">{pending ? "Sending…" : "Send report"}</Button>
          </div>
        </form>
      </dialog>
      <Toast message={state.done ? "Thanks — an admin will review it." : undefined} />
    </>
  );
}
