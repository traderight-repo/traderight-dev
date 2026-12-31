import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { onboardingFor, type OnboardingStep } from "@/lib/onboarding";
import { Card } from "../ui";
import { hideOnboarding } from "./onboarding-actions";

const row = "flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-2 text-[15px]";

function Step({ s }: { s: OnboardingStep }) {
  const body = (
    <>
      <span aria-hidden className="w-6 text-center text-lg">{s.done ? <Check className="mx-auto size-5 text-ok" /> : s.emoji}</span>
      <span className={`flex-1 ${s.done ? "text-muted line-through" : ""}`}>
        {s.label}
        {s.optional && <span className="text-muted"> (optional)</span>}
        {s.done && <span className="sr-only"> (done)</span>}
      </span>
      {s.soon ? <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted">Coming soon</span>
        : !s.done && <ChevronRight aria-hidden className="size-4 text-muted" />}
    </>
  );
  return s.href && !s.done && !s.soon
    ? <Link href={s.href} className={`${row} hover:bg-surface-hover`}>{body}</Link>
    : <div className={row} aria-disabled={s.soon || undefined}>{body}</div>;
}

/** "Get started" checklist on Discover; hides itself once the required steps are done or the member taps Hide. */
export async function OnboardingCard({ userId }: { userId: string }) {
  const o = await onboardingFor(userId);
  if (!o) return null;
  return (
    <Card className="p-4">
      <section aria-labelledby="get-started">
        <div className="flex items-center justify-between gap-2">
          <h2 id="get-started" className="text-lg font-bold">Get started</h2>
          <form action={hideOnboarding}>
            <button className="min-h-11 rounded-[var(--radius-control)] px-3 text-sm font-semibold text-muted hover:bg-surface-hover">Hide</button>
          </form>
        </div>
        <p className="text-sm text-muted">{o.done} of {o.total} done</p>
        <div className="my-3 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Get started progress"
          aria-valuemin={0} aria-valuemax={o.total} aria-valuenow={o.done}>
          <div className="h-full rounded-full bg-ok" style={{ width: `${(o.done / o.total) * 100}%` }} />
        </div>
        <ul className="flex flex-col">
          {o.steps.map((s) => <li key={s.key}><Step s={s} /></li>)}
        </ul>
      </section>
    </Card>
  );
}
