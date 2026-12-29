"use client";

import { type ChangeEvent, useActionState, useState } from "react";
import { Camera } from "lucide-react";
import { shrink } from "@/lib/shrink-image";
import { Button } from "../../ui";
import { type AvatarState, saveAvatar } from "./actions";

const pickButton = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] bg-secondary px-4 py-2 font-semibold text-navy hover:brightness-95 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy md:min-h-10";

/** Pick → re-encode in the browser (strips EXIF incl. GPS) → preview → save. Also removes the photo. */
export function AvatarForm({ hasPhoto }: { hasPhoto: boolean }) {
  const [state, action, pending] = useActionState(saveAvatar, {} as AvatarState);
  const [preparing, setPreparing] = useState(false);
  const [pickError, setPickError] = useState<string>();
  // tied to the state it was picked under, so a finished save hides it without an effect
  const [picked, setPicked] = useState<{ url: string; under: AvatarState }>();
  const preview = picked?.under === state ? picked.url : undefined;

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    setPickError(undefined);
    setPicked(undefined);
    if (!file) return;
    setPreparing(true);
    const small = await shrink(file);
    setPreparing(false);
    // not re-encoded means EXIF (incl. GPS) is still in it: never upload that to a public photo
    if (small === file) {
      input.value = "";
      setPickError("Try a JPEG or PNG photo.");
      return;
    }
    const dt = new DataTransfer();
    dt.items.add(small);
    input.files = dt.files;
    setPicked({ url: URL.createObjectURL(small), under: state });
  }

  const error = pickError ?? state.error;
  return (
    <form action={action} className="flex flex-col items-center gap-2 md:items-end">
      <div className="flex flex-wrap justify-center gap-2">
        <label className={pickButton}>
          <Camera aria-hidden className="size-5" />
          {preparing ? "Preparing photo…" : hasPhoto ? "Change photo" : "Add photo"}
          <input
            name="photo" type="file" accept="image/jpeg,image/png,image/heic,image/heif" onChange={onPick}
            aria-describedby="avatar-status" className="sr-only"
          />
        </label>
        {hasPhoto && !preview && (
          <Button variant="secondary" name="intent" value="remove" disabled={pending}>Remove photo</Button>
        )}
      </div>
      {preview && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
          <img src={preview} alt="New profile photo preview" className="size-16 rounded-full object-cover" />
          <Button disabled={pending}>{pending ? "Saving…" : "Save photo"}</Button>
          <Button type="button" variant="ghost" onClick={() => setPicked(undefined)}>Cancel</Button>
        </div>
      )}
      <p id="avatar-status" role="status" className={`text-sm ${error ? "text-danger" : "text-ok-strong"}`}>
        {error ?? state.saved ?? ""}
      </p>
    </form>
  );
}
