import type { ReactNode } from "react";
import { TERMS_VERSION } from "@/lib/terms";
import { NavyShell } from "./index";

/** Frame for /terms and /privacy. Shows a draft notice until TERMS_VERSION is a reviewed version. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <NavyShell>
      <h1 className="mb-2 text-[30px] leading-tight font-extrabold tracking-[-0.5px]">{title}</h1>
      <p className="mb-6 font-mono text-[11px] tracking-[1.5px] text-amber uppercase">Version {TERMS_VERSION}</p>
      {TERMS_VERSION.endsWith("draft") && (
        <p role="note" className="mb-6 rounded-card border border-amber/50 bg-amber/10 p-3 text-sm">
          Draft for the TradeRight beta, pending legal review. We&apos;ll ask you to agree again if it changes materially.
        </p>
      )}
      <div className="space-y-4 text-[15px] leading-relaxed text-navy-muted [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-extrabold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
    </NavyShell>
  );
}
