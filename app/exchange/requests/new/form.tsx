"use client";

import { type ChangeEvent, useActionState, useState } from "react";
import Link from "next/link";
import { ImagePlus } from "lucide-react";
import { CATEGORIES, CATEGORY } from "@/lib/categories";
import { shrink } from "@/lib/shrink-image";
import { Button, Field } from "../../../ui";
import { type PostState, postRequest } from "./actions";

const initial: PostState = { errors: {}, values: {} };

export function PostForm() {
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
    <form action={action} key={JSON.stringify(values)} className="flex flex-col gap-5 rounded-card bg-card p-5 shadow-card md:p-6">
      <fieldset className="flex flex-col gap-1.5" aria-describedby="category-error">
        <legend className="field-label mb-1.5">Category</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const { label, Icon, accent } = CATEGORY[c];
            return (
              <label key={c} className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-semibold hover:brightness-95 has-checked:bg-navy has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy md:min-h-9 ${accent}`}>
                <input type="radio" name="category" value={c} required defaultChecked={values.category === c} className="sr-only" />
                <Icon aria-hidden className="size-4" />
                {label}
              </label>
            );
          })}
        </div>
        <p id="category-error" className="field-error" aria-live="polite">{errors.category}</p>
      </fieldset>

      <div className="grid grid-cols-[1fr_7rem] items-start gap-3">
        <Field id="partNumber" label="Part number (optional)" error={errors.partNumber}>
          <input
            id="partNumber" name="partNumber" maxLength={60} defaultValue={values.partNumber} placeholder="e.g. 6242Y-2.5"
            aria-invalid={!!errors.partNumber} aria-describedby="partNumber-error" className="field-input font-mono"
          />
        </Field>
        <Field id="quantity" label="Quantity" error={errors.quantity}>
          <input
            id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={999} step={1} required
            defaultValue={values.quantity || "1"} aria-invalid={!!errors.quantity} aria-describedby="quantity-error" className="field-input min-h-11"
          />
        </Field>
      </div>

      <Field id="description" label="What do you need?" error={errors.description}>
        <textarea
          id="description" name="description" required minLength={5} maxLength={1000} rows={4} defaultValue={values.description}
          placeholder="e.g. 60m of 2.5mm² twin & earth for a job on Friday"
          aria-invalid={!!errors.description} aria-describedby="description-error" className="field-input"
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="photo" className="field-label">Photo (optional)</label>
        <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-line bg-paper px-4 py-5 text-center text-sm text-muted hover:bg-surface-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy">
          <input
            id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/heic,image/heif" onChange={onPick}
            aria-invalid={!!photoMessage} aria-describedby="photo-help photo-error" className="sr-only"
          />
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
            <img src={preview} alt="Selected photo" className="max-h-48 w-fit rounded-[var(--radius-control)] object-cover" />
          ) : (
            <ImagePlus aria-hidden className="size-7 text-ok" />
          )}
          <span className="font-semibold text-navy">{preview ? "Change photo" : "Add a photo"}</span>
          <span>JPEG, PNG or HEIC</span>
        </label>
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
