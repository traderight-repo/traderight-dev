import Link from "next/link";
import { ForgotPasswordForm } from "./form";

export const metadata = { title: "Reset your password — TradeExchange" };

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-2 text-2xl font-semibold">Reset your password</h1>
      <p className="mb-8 text-zinc-600 dark:text-zinc-400">Enter your email and we&apos;ll send you a reset link.</p>
      <ForgotPasswordForm />
      <p className="mt-6 text-sm">
        <Link href="/sign-in" className="underline">Back to sign in</Link>
      </p>
    </main>
  );
}
