"use client";

import Link from "next/link";
import { type KeyboardEvent, useActionState, useRef, useState } from "react";
import { STATES } from "@/lib/states";
import { SuburbInput } from "../exchange/suburb-form";
import { Button, Field } from "../ui";
import { PasswordInput } from "../ui/password-input";
import { register, type RegisterState } from "./actions";

const initial: RegisterState = { errors: {}, values: {} };
const STEP_1 = ["name", "email", "password", "phone"] as const;

/** Two steps in one form (account, then licence and suburb) so the server action and field names stay the same. */
export function RegisterForm({ inviteCode }: { inviteCode: string }) {
  const [state, action, pending] = useActionState(register, initial);
  const { errors, values } = state;
  const [step, setStep] = useState(1);
  // kept client-side so a server error on step 2 doesn't make the member retype it; the server never echoes it
  const [password, setPassword] = useState("");
  const step1 = useRef<HTMLDivElement>(null);

  // after each server reply, show the step with the first error
  const [shownFor, setShownFor] = useState(state);
  if (shownFor !== state) {
    setShownFor(state);
    setStep(STEP_1.some((f) => errors[f]) ? 1 : 2);
  }

  function advance() {
    // step 2's fields are hidden but required, so step 1 is checked by hand rather than by a submit
    const bad = [...step1.current!.querySelectorAll("input")].find((f) => !f.checkValidity());
    if (bad) {
      bad.focus();
      bad.reportValidity();
      return;
    }
    setStep(2);
    requestAnimationFrame(() => document.getElementById("licenceNumber")?.focus());
  }

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (step === 1 && e.key === "Enter" && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      advance();
    }
  }

  const field = (name: string, label: string, type = "text", autoComplete?: string) => (
    <Field id={name} label={label} error={errors[name as keyof typeof errors]}>
      <input
        id={name} name={name} type={type} required autoComplete={autoComplete}
        autoCapitalize={autoComplete === "name" ? "words" : undefined}
        defaultValue={values[name]}
        aria-invalid={!!errors[name as keyof typeof errors]}
        aria-describedby={`${name}-error`}
        className="field-input"
      />
    </Field>
  );

  return (
    // key resets defaultValues after each server round-trip
    <form action={action} onKeyDown={onKeyDown} key={JSON.stringify(values)} className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold text-muted" aria-live="polite">
          Step {step} of 2 · {step === 1 ? "Your account" : "Your licence"}
        </p>
        <div aria-hidden className="mt-2 grid grid-cols-2 gap-1.5">
          <span className="h-1 rounded-full bg-navy" />
          <span className={`h-1 rounded-full ${step === 2 ? "bg-navy" : "bg-secondary"}`} />
        </div>
      </div>

      <div ref={step1} className={step === 1 ? "flex flex-col gap-4" : "hidden"}>
        {field("name", "Full name", "text", "name")}
        {field("email", "Email", "email", "email")}
        <Field id="password" label="Password (8+ characters)" error={errors.password}>
          <PasswordInput
            id="password" name="password" required minLength={8} maxLength={128} autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password} aria-describedby="password-error"
          />
        </Field>
        {field("phone", "Mobile phone", "tel", "tel")}
        <Button type="button" onClick={advance}>Continue</Button>
      </div>

      <div className={step === 2 ? "flex flex-col gap-4" : "hidden"}>
        {field("licenceNumber", "Electrical licence number")}
        <Field id="licenceState" label="State or territory of your licence" error={errors.licenceState}>
          <select
            id="licenceState" name="licenceState" defaultValue={values.licenceState ?? ""}
            aria-invalid={!!errors.licenceState} aria-describedby="licenceState-error" className="field-input"
          >
            <option value="">Same as my home suburb</option>
            {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field id="homeSuburb" label="Home suburb" error={errors.homeSuburb}>
          <SuburbInput id="homeSuburb" defaultValue={values.homeSuburb} error={errors.homeSuburb} />
        </Field>
        <input type="hidden" name="inviteCode" value={inviteCode} />
        <div className="flex flex-col gap-1.5">
          <label className="flex items-start gap-3 py-2 text-sm">
            <input
              type="checkbox" name="terms" required className="mt-0.5 size-6 flex-none accent-navy"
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
        <div className="flex gap-3">
          <Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button>
          <Button
            variant="amber" disabled={pending} className="flex-1"
            onClick={(e) => {
              // a step 1 field gone invalid can't show its message while hidden
              if (step1.current?.querySelector(":invalid")) {
                e.preventDefault();
                setStep(1);
              }
            }}
          >
            {pending ? "Creating account…" : "Create account"}
          </Button>
        </div>
      </div>
    </form>
  );
}
