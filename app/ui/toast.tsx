"use client";

import { useEffect, useState } from "react";

/**
 * Transient confirmation, e.g. `<Toast message={(await searchParams).toast} />` after a redirect to `?toast=Offer+accepted`.
 * Hides after 4 s and drops `toast` from the URL so a refresh doesn't repeat it.
 */
export function Toast({ message }: { message?: string }) {
  const [dismissed, setDismissed] = useState<string>();

  useEffect(() => {
    if (!message) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("toast")) {
      url.searchParams.delete("toast");
      window.history.replaceState(window.history.state, "", url);
    }
    const timer = setTimeout(() => setDismissed(message), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const show = !!message && dismissed !== message;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-7">
      {show && (
        <div className="flex animate-fade-in items-center gap-2.5 rounded-full bg-navy px-5 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_rgb(0_0_0/0.3)]">
          <span aria-hidden className="text-amber">✓</span> {message}
        </div>
      )}
    </div>
  );
}
