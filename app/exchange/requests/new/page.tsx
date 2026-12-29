import { requireLanding } from "@/lib/access";
import { CATEGORIES } from "@/lib/exchange";
import { PostForm } from "./form";

export const metadata = { title: "Post a request · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

export default async function NewRequestPage() {
  await requireLanding("/exchange");
  return (
    <div className="mx-auto max-w-[680px]">
      <h1 className="text-2xl font-bold">Post a request</h1>
      <p className="mt-1 mb-5 text-sm text-muted">Tell local members what you need. They&apos;ll send you offers; you pick one.</p>
      <PostForm categories={CATEGORIES} />
    </div>
  );
}
