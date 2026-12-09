"use client";

import { type ChangeEvent, useActionState, useState } from "react";
import { uploadLicence, type UploadState } from "./actions";

// 2000px keeps licence text legible for admins while bringing phone photos well under the 4 MB server cap
const MAX_EDGE = 2000;

// Re-encode in the browser: smaller upload and strips EXIF (incl. GPS). The server still validates everything.
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file); // applies EXIF orientation; throws where the format can't be decoded
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // e.g. HEIC outside Safari: send the original, the server's size cap applies
  }
}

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
      <label htmlFor="licence" className="text-sm font-medium">
        {hasPhoto ? "Replace your licence photo" : "Photo of your electrical licence"}
      </label>
      <input
        id="licence" name="licence" type="file" required onChange={onPick}
        accept="image/jpeg,image/png,image/heic,image/heif"
        aria-describedby="licence-help licence-status"
      />
      <p id="licence-help" className="text-sm text-zinc-600 dark:text-zinc-400">
        JPEG, PNG or HEIC. Make sure your name and licence number are readable.
        Only our verification team sees it, and it&apos;s deleted once your account is verified.
      </p>
      <p id="licence-status" role="status" className={state.error ? "text-sm text-red-600" : "text-sm text-green-700"}>
        {state.error ?? (state.done ? "Thanks — your licence is in the queue. We aim to verify within 48 hours." : "")}
      </p>
      <button disabled={pending || preparing} className="rounded bg-black px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {preparing ? "Preparing photo…" : pending ? "Uploading…" : "Upload"}
      </button>
    </form>
  );
}
