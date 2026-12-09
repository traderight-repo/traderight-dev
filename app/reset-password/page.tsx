import { Suspense } from "react";
import { ResetPasswordForm } from "./form";

export const metadata = { title: "Choose a new password — TradeExchange" };

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-8 text-2xl font-semibold">Choose a new password</h1>
      {/* the token comes from the URL, which isn't known at prerender */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
