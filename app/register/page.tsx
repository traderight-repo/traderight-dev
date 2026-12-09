import { RegisterForm } from "./form";

export const metadata = { title: "Join TradeExchange" };

export default function RegisterPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="mb-2 text-2xl font-semibold">Join TradeExchange</h1>
      <p className="mb-8 text-zinc-600 dark:text-zinc-400">
        After you sign up you&apos;ll upload a photo of your electrical licence. We verify accounts within 48 hours.
      </p>
      <RegisterForm />
    </main>
  );
}
