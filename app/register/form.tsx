"use client";

import { useActionState } from "react";
import { HOME_REGIONS } from "@/lib/member";
import { register, type RegisterState } from "./actions";

const initial: RegisterState = { errors: {}, values: {} };
const input = "w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, initial);
  const { errors, values } = state;

  const field = (name: string, label: string, type = "text", autoComplete?: string) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="text-sm font-medium">{label}</label>
      <input
        id={name} name={name} type={type} required autoComplete={autoComplete}
        defaultValue={type === "password" ? undefined : values[name]}
        aria-invalid={!!errors[name as keyof typeof errors]}
        aria-describedby={`${name}-error`}
        className={input}
      />
      <p id={`${name}-error`} className="text-sm text-red-600" aria-live="polite">
        {errors[name as keyof typeof errors]}
      </p>
    </div>
  );

  return (
    // key resets defaultValues after each server round-trip
    <form action={action} key={JSON.stringify(values)} className="flex flex-col gap-4">
      {field("name", "Full name", "text", "name")}
      {field("email", "Email", "email", "email")}
      {field("password", "Password (8+ characters)", "password", "new-password")}
      {field("phone", "Mobile phone", "tel", "tel")}
      {field("licenceNumber", "WA electrical licence number")}
      <div className="flex flex-col gap-1">
        <label htmlFor="homeRegion" className="text-sm font-medium">Home region</label>
        <select
          id="homeRegion" name="homeRegion" required defaultValue={values.homeRegion ?? ""}
          aria-invalid={!!errors.homeRegion} aria-describedby="homeRegion-error" className={input}
        >
          <option value="" disabled>Choose…</option>
          {HOME_REGIONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        <p id="homeRegion-error" className="text-sm text-red-600" aria-live="polite">{errors.homeRegion}</p>
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Licence state: <strong>WA</strong> — the pilot is open to WA-licensed electricians in Perth.
      </p>
      <p className="text-sm text-red-600" role="alert">{errors.form}</p>
      <button disabled={pending} className="rounded bg-black px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
