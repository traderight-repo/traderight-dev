"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { X } from "lucide-react";

const KEY = "licence-banner-hidden";
const EVENT = "licence-banner";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

/** Small notice for pending members; hidden for the rest of the browser session once closed. */
export function LicenceBanner({ uploaded }: { uploaded: boolean }) {
  const hidden = useSyncExternalStore(subscribe, () => sessionStorage.getItem(KEY) === "1", () => false);
  if (hidden) return null;
  return (
    <div role="status" className="mx-auto mb-4 flex max-w-[680px] items-center gap-2 rounded-card bg-amber/15 py-1 pr-1 pl-4 text-sm">
      <p className="flex-1">
        {uploaded ? "Your licence is being checked — usually within 48 hours. " : "You're in! Upload your licence to get verified. "}
        <Link href="/licence" className="font-semibold text-navy underline underline-offset-4">
          {uploaded ? "Details" : "Upload your licence"}
        </Link>
      </p>
      <button
        type="button" aria-label="Hide this notice"
        onClick={() => { sessionStorage.setItem(KEY, "1"); window.dispatchEvent(new Event(EVENT)); }}
        className="flex size-11 flex-none items-center justify-center rounded-full hover:bg-surface-hover"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
