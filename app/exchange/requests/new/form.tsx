"use client";

import { type ChangeEvent, useActionState, useState } from "react";
import Link from "next/link";
import { shrink } from "@/lib/shrink-image";
import { Button, Field } from "../../../ui";
import { type PostState, postRequest } from "./actions";

const initial: PostState = { errors: {}, values: {} };

export function PostForm({ categories }: { categories: readonly string[] }) {
  const [state, action, pending] = useActionState(postRequest, initial);
  const { errors, values } = state;
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const [preview, setPreview] = useState<string>();

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    setPhotoError(undefined);
    setPreview(undefined);
    if (!file) return;
    setPreparing(true);
    const small = await shrink(file);
    setPreparing(false);
    // not re-encoded means EXIF (incl. GPS) is still in it: never upload that to a public photo
    if (small === file) {
      input.value = "";
      setPhotoError("Try a JPEG or PNG photo.");
      return;
    }
    const dt = new DataTransfer();
    dt.items.add(small);
    input.files = dt.files;
    setPreview(URL.createObjectURL(small));
  }

  const photoMessage = photoError ?? errors.photo;
  return (
    // key resets defaultValues after each server round-trip
    <form action={action} key={JSON.stringify(values)} className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-5 md:p-6">
      <fieldset className="flex flex-col gap-1.5" aria-describedby="category-error">
        <legend className="field-label mb-1.5">Category</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {categories.map((c) => (
            <label key={c} className="cursor-pointer rounded-card border-2 border-line bg-card px-3 py-2.5 text-center text-sm font-semibold capitalize has-checked:border-navy has-checked:bg-navy has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-navy">
              <input type="radio" name="category" value={c} required defaultChecked={values.category === c} className="sr-only" />
              {c}
            </label>
          ))}
        </div>
        <p id="category-error" className="field-error" aria-live="polite">{errors.category}</p>
      </fieldset>

      <Field id="partNumber" label="Part number (optional)" error={errors.partNumber}>
        <input
          id="partNumber" name="partNumber" maxLength={60} defaultValue={values.partNumber} placeholder="e.g. 6242Y-2.5"
          aria-invalid={!!errors.partNumber} aria-describedby="partNumber-error" className="field-input font-mono"
        />
      </Field>

      <Field id="description" label="What do you need?" error={errors.description}>
        <textarea
          id="description" name="description" required minLength={5} maxLength={1000} rows={4} defaultValue={values.description}
          placeholder="e.g. 60m of 2.5mm² twin & earth for a job on Friday"
          aria-invalid={!!errors.description} aria-describedby="description-error" className="field-input"
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="photo" className="field-label">Photo (optional)</label>
        <input
          id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/heic,image/heif" onChange={onPick}
          aria-invalid={!!photoMessage} aria-describedby="photo-help photo-error"
          className="field-input file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-1.5 file:font-bold file:text-white"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
        {preview && <img src={preview} alt="Selected photo" className="mt-1 h-32 w-fit rounded-card border border-line object-cover" />}
        <p id="photo-help" className="text-sm text-muted">Shown to verified members with your request. Location data is removed before upload.</p>
        <p id="photo-error" className="field-error" aria-live="polite">{photoMessage}</p>
      </div>

      <p className="field-error" role="alert">
        {errors.form}
        {state.needsSuburb && <> <Link href="/exchange/profile" className="font-bold text-navy underline">Go to your profile</Link></>}
      </p>
      <Button variant="amber" disabled={pending || preparing} className="text-base">
        {preparing ? "Preparing photo…" : pending ? "Posting…" : "Post request"}
      </Button>
    </form>
  );
}
