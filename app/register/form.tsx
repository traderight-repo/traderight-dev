"use client";

import Link from "next/link";
import { useActionState } from "react";
import { STATES } from "@/lib/states";
import { SuburbInput } from "../exchange/suburb-form";
import { Button, Field } from "../ui";
import { register, type RegisterState } from "./actions";

const initial: RegisterState = { errors: {}, values: {} };

export function RegisterForm({ inviteCode }: { inviteCode: string }) {
  const [state, action, pending] = useActionState(register, initial);
  const { errors, values } = state;

  const field = (name: string, label: string, type = "text", autoComplete?: string) => (
    <Field id={name} label={label} error={errors[name as keyof typeof errors]}>
      <input
        id={name} name={name} type={type} required autoComplete={autoComplete}
        defaultValue={type === "password" ? undefined : values[name]}
        aria-invalid={!!errors[name as keyof typeof errors]}
        aria-describedby={`${name}-error`}
        className="field-input"
      />
    </Field>
  );

  return (
    // key resets defaultValues after each server round-trip
    <form action={action} key={JSON.stringify(values)} className="flex flex-col gap-4">
      {field("name", "Full name", "text", "name")}
      {field("email", "Email", "email", "email")}
      {field("password", "Password (8+ characters)", "password", "new-password")}
      {field("phone", "Mobile phone", "tel", "tel")}
      {field("licenceNumber", "Electrical licence number")}
      <Field id="homeSuburb" label="Home suburb" error={errors.homeSuburb}>
        <SuburbInput id="homeSuburb" defaultValue={values.homeSuburb} error={errors.homeSuburb} />
      </Field>
      <Field id="licenceState" label="State or territory of your licence" error={errors.licenceState}>
        <select
          id="licenceState" name="licenceState" defaultValue={values.licenceState ?? ""}
          aria-invalid={!!errors.licenceState} aria-describedby="licenceState-error" className="field-input"
        >
          <option value="">Same as my home suburb</option>
          {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Field>
      <input type="hidden" name="inviteCode" value={inviteCode} />
      <div className="flex flex-col gap-1.5">
        <label className="flex items-start gap-3 py-2 text-sm">
          <input
            type="checkbox" name="terms" required className="mt-0.5 size-6 flex-none accent-amber"
            aria-invalid={!!errors.terms} aria-describedby="terms-error"
          />
          <span>
            I agree to the <Link href="/terms" target="_blank" className="font-semibold underline">terms of use</Link>
            {" and "}<Link href="/privacy" target="_blank" className="font-semibold underline">privacy policy</Link>, including that payment
            and goods are arranged directly between members.
          </span>
        </label>
        <p id="terms-error" className="field-error" aria-live="polite">{errors.terms}</p>
      </div>
      <p className="field-error" role="alert">{errors.form}</p>
      <Button variant="amber" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
