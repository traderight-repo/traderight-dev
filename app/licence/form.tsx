"use client";

import { type ChangeEvent, useActionState, useState } from "react";
import { shrink } from "@/lib/shrink-image";
import { Button } from "../ui";
import { uploadLicence, type UploadState } from "./actions";

export function LicenceForm({ hasPhoto }: { hasPhoto: boolean }) {
  const [state, action, pending] = useActionState(uploadLicence, {} as UploadState);
  const [preparing, setPreparing] = useState(false);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setPreparing(true);
    const small = await shrink(file);
    if (small !== file) {
      const dt = new DataTransfer();
      dt.items.add(small);
      input.files = dt.files;
    }
    setPreparing(false);
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="licence" className="field-label">
        {hasPhoto ? "Replace your licence photo" : "Photo of your electrical licence"}
      </label>
      <input
        id="licence" name="licence" type="file" required onChange={onPick}
        accept="image/jpeg,image/png,image/heic,image/heif"
        aria-describedby="licence-help licence-status"
        className="field-input file:mr-3 file:rounded-md file:border-0 file:bg-amber file:px-3 file:py-1.5 file:font-bold file:text-navy"
      />
      <p id="licence-help" className="text-sm text-navy-muted">
        JPEG, PNG or HEIC. Make sure your name and licence number are readable.
        Only our verification team sees it, and it&apos;s deleted once your account is verified.
      </p>
      <p id="licence-status" role="status" className={state.error ? "field-error" : "text-sm text-green-300"}>
        {state.error ?? (state.done ? "Thanks — your licence is in the queue. We aim to verify within 48 hours." : "")}
      </p>
      <Button variant="amber" disabled={pending || preparing}>
        {preparing ? "Preparing photo…" : pending ? "Uploading…" : "Upload"}
      </Button>
    </form>
  );
}
