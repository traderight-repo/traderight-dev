"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** "Send feedback" that remembers which page the member was on. */
export function FeedbackLink({ className, children = "Send feedback" }: { className?: string; children?: ReactNode }) {
  const from = usePathname();
  return <Link href={`/exchange/feedback?from=${encodeURIComponent(from)}`} className={className}>{children}</Link>;
}
