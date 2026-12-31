"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "../ui";
import { PasswordInput } from "../ui/password-input";


export function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // better-auth redirects here with ?error=INVALID_TOKEN when the link is bad or expired
  if (!token) {
    return (
      <p role="alert" className="text-sm">
        This reset link is invalid or has expired. <Link href="/forgot-password" className="font-semibold underline">Request a new one</Link>.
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
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="field-label">New password (8+ characters)</label>
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" />
      </div>
      <p role="alert" className="field-error">{error}</p>
      <Button disabled={pending}>
        {pending ? "Saving…" : "Set new password"}
      </Button>
    </form>
  );
}
