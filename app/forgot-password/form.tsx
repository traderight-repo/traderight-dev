"use client";

import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

const input = "w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

export function ForgotPasswordForm() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    const { error } = await authClient.requestPasswordReset({
      email: String(form.get("email")),
      redirectTo: "/reset-password",
    });
    setPending(false);
    // same message whether or not the account exists, so this form can't be used to find members
    setMessage(error?.status === 429
      ? "Too many attempts. Please wait a minute and try again."
      : "If an account exists for that email, we've sent a link to reset your password.");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-sm font-medium">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className={input} />
      </div>
      <p role="status" className="text-sm">{message}</p>
      <button disabled={pending} className="rounded bg-black px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
