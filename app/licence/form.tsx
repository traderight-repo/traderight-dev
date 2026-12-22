"use client";

import { type ChangeEvent, useActionState, useState } from "react";
import { LICENCE_TOO_BIG, MAX_LICENCE_BYTES, shrink } from "@/lib/shrink-image";
import { Button } from "../ui";
import { uploadLicence, type UploadState } from "./actions";

export function LicenceForm({ hasPhoto }: { hasPhoto: boolean }) {
  const [state, action, pending] = useActionState(uploadLicence, {} as UploadState);
  const [preparing, setPreparing] = useState(false);
  // a photo the browser can't shrink (e.g. HEIC outside Safari) would exceed the server-action body limit and crash the page
  const [tooBig, setTooBig] = useState(false);
  const error = tooBig ? LICENCE_TOO_BIG : state.error;

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    setTooBig(false);
    if (!file) return;
    setPreparing(true);
    const small = await shrink(file);
    if (small !== file) {
      const dt = new DataTransfer();
      dt.items.add(small);
      input.files = dt.files;
    }
    setTooBig(small.size > MAX_LICENCE_BYTES);
    setPreparing(false);
  }

  return (
    <form action={action} onSubmit={(e) => { if (tooBig) e.preventDefault(); }} className="flex flex-col gap-3">
      <label htmlFor="licence" className="field-label">
        {hasPhoto ? "Replace your licence photo" : "Photo of your electrical licence"}
      </label>
      <input
        id="licence" name="licence" type="file" required onChange={onPick}
        accept="image/jpeg,image/png,image/heic,image/heif"
        aria-describedby="licence-help licence-status" aria-invalid={!!error}
        className="field-input file:mr-3 file:rounded-md file:border-0 file:bg-amber file:px-3 file:py-1.5 file:font-bold file:text-navy"
      />
      <p id="licence-help" className="text-sm text-navy-muted">
        JPEG, PNG or HEIC. Make sure your name and licence number are readable.
        Only our verification team sees it, and it&apos;s deleted once your account is verified.
      </p>
      <p id="licence-status" role="status" className={error ? "field-error" : "text-sm text-green-300"}>
        {error ?? (state.done ? "Thanks — your licence is in the queue. We aim to verify within 48 hours." : "")}
      </p>
      <Button variant="amber" disabled={pending || preparing}>
        {preparing ? "Preparing photo…" : pending ? "Uploading…" : "Upload"}
      </Button>
    </form>
  );
}
