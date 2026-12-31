"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../ui";

/** "Back to TradeRight" button; with `auto`, also counts down and goes back on its own (stoppable: WCAG 2.2.1). */
export function BackCountdown({ to, seconds = 5, auto = false }: { to: string; seconds?: number; auto?: boolean }) {
  const router = useRouter();
  const [left, setLeft] = useState(auto ? seconds : null); // null = no countdown
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) return router.replace(to);
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left, to, router]);
  return (
    <div className="mb-6 flex flex-col gap-2">
      <Button type="button" onClick={() => router.push(to)}>Back to TradeRight</Button>
      {left !== null && (
        <p aria-live="polite" className="text-center text-sm text-muted">
          Taking you back in <span className="font-semibold tabular-nums text-navy">{left}</span>…{" "}
          <button type="button" onClick={() => setLeft(null)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
            Stay here
          </button>
        </p>
      )}
    </div>
  );
}
