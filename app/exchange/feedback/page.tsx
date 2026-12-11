import { requireLanding } from "@/lib/access";
import { FEEDBACK_MAX } from "@/lib/feedback";
import { FeedbackForm } from "./form";

export const instant = false; // per-request session check; no useful static shell

export default async function FeedbackPage({ searchParams }: PageProps<"/exchange/feedback">) {
  await requireLanding("/exchange");
  const from = String((await searchParams).from ?? "/exchange");
  return (
    <div className="mx-auto max-w-[640px]">
      <h1 className="text-[26px] font-extrabold tracking-[-0.5px]">Send feedback</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        You&apos;re one of the first electricians on TradeExchange. Tell us about bugs, confusing bits or what you wish it did.
        To report a member or a listing, use the Report link on it instead.
      </p>
      <FeedbackForm from={from} max={FEEDBACK_MAX} />
    </div>
  );
}
