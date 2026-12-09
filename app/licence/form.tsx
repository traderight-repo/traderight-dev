"use client";

import { useActionState } from "react";
import { uploadLicence, type UploadState } from "./actions";

export function LicenceForm({ hasPhoto }: { hasPhoto: boolean }) {
  const [state, action, pending] = useActionState(uploadLicence, {} as UploadState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="licence" className="text-sm font-medium">
        {hasPhoto ? "Replace your licence photo" : "Photo of your electrical licence"}
      </label>
      <input
        id="licence" name="licence" type="file" required
        accept="image/jpeg,image/png,image/heic,image/heif"
        aria-describedby="licence-help licence-status"
      />
      <p id="licence-help" className="text-sm text-zinc-600 dark:text-zinc-400">
        JPEG, PNG or HEIC, up to 4 MB. Make sure your name and licence number are readable.
        Only our verification team sees it, and it&apos;s deleted once your account is verified.
      </p>
      <p id="licence-status" role="status" className={state.error ? "text-sm text-red-600" : "text-sm text-green-700"}>
        {state.error ?? (state.done ? "Thanks — your licence is in the queue. We aim to verify within 48 hours." : "")}
      </p>
      <button disabled={pending} className="rounded bg-black px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {pending ? "Uploading…" : "Upload"}
      </button>
    </form>
  );
}
