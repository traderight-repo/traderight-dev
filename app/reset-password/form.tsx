"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

const input = "w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

export function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // better-auth redirects here with ?error=INVALID_TOKEN when the link is bad or expired
  if (!token) {
    return (
      <p role="alert" className="text-sm">
        This reset link is invalid or has expired. <Link href="/forgot-password" className="underline">Request a new one</Link>.
      </p>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError("");
    const { error } = await authClient.resetPassword({ newPassword: String(form.get("password")), token: token! });
    if (error) {
      setPending(false);
      setError(error.status === 429 ? "Too many attempts. Please wait a minute and try again."
        : error.code === "INVALID_TOKEN" ? "This reset link is invalid or has expired. Request a new one."
        : error.message ?? "Could not reset your password.");
      return;
    }
    router.replace("/sign-in");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-sm font-medium">New password (8+ characters)</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className={input} />
      </div>
      <p role="alert" className="text-sm text-red-600">{error}</p>
      <button disabled={pending} className="rounded bg-black px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}
