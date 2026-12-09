import Link from "next/link";
import { SignInForm } from "./form";

export const metadata = { title: "Sign in — TradeExchange" };

export default function SignInPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-8 text-2xl font-semibold">Sign in</h1>
      <SignInForm />
      <p className="mt-6 text-sm">
        <Link href="/forgot-password" className="underline">Forgot password?</Link>
      </p>
      <p className="mt-2 text-sm">
        New to TradeExchange? <Link href="/register" className="underline">Create an account</Link>
      </p>
    </main>
  );
}
