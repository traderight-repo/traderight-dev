"use client";

import { useActionState } from "react";
import { resolve, type ResolveState } from "./actions";

const btn = "rounded-card px-4 py-3 font-bold text-white disabled:opacity-50";

export function ResolveForm({ reportId, canHide }: { reportId: string; canHide: boolean }) {
  const [state, action, pending] = useActionState(resolve, {} as ResolveState);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="reportId" value={reportId} />
      <label htmlFor="note" className="text-sm font-semibold">Note (required; kept in the audit log, not shown to members)</label>
      <textarea id="note" name="note" rows={3} required className="field-input" aria-describedby="resolve-status" />
      <p id="resolve-status" role="status" aria-live="polite" className="field-error">
        {state.error ?? ""}
      </p>
      <div className="flex flex-wrap gap-2">
        {canHide && <button name="action" value="hide" disabled={pending} className={`${btn} bg-red-700`}>Hide</button>}
        <button name="action" value="dismiss" disabled={pending} className={`${btn} bg-navy`}>Dismiss</button>
      </div>
    </form>
  );
}
