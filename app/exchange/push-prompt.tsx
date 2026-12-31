"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellRing, Share, X } from "lucide-react";
import { type PushState, PushToggle, pushState } from "../ui/push-toggle";

const KEY = "push-prompt-snoozed-at";
const EVENT = "push-prompt";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
const snoozed = () => Date.now() - Number(localStorage.getItem(KEY) ?? 0) < SNOOZE_MS;

/** Asks this device to turn on notifications, or on an iPhone Safari tab to add the app to the Home Screen first. "Not now" hides it for 7 days. */
export function PushPrompt() {
  const hidden = useSyncExternalStore(subscribe, snoozed, () => true);
  const [state, setState] = useState<PushState>("loading");
  useEffect(() => {
    pushState().then(setState, () => setState("unsupported"));
  }, []);
  if (hidden || (state !== "install" && state !== "off")) return null;

  return (
    <div role="status" className="mx-auto mb-4 flex max-w-[680px] items-start gap-3 rounded-card bg-navy/5 py-3 pr-1 pl-4 text-sm">
      <BellRing aria-hidden className="mt-0.5 size-5 flex-none text-navy" />
      <div className="flex-1">
        {state === "install" ? (
          <>
            <p className="font-semibold">Get offer alerts on your iPhone</p>
            <p className="mt-1 text-muted">
              Tap <Share aria-label="Share" className="inline size-4 align-text-bottom text-navy" /> Share → <span className="font-semibold text-navy">Add to Home Screen</span>,
              then open TradeExchange from your Home Screen.
            </p>
          </>
        ) : (
          <>
            <p className="font-semibold">Don&apos;t miss an offer</p>
            <p className="mt-1 text-muted">Get a notification when someone makes an offer or messages you.</p>
            <PushToggle onChange={setState}
              className="mt-2 inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-navy px-4 font-semibold text-white hover:bg-navy-deep disabled:opacity-60" />
          </>
        )}
      </div>
      <button
        type="button" aria-label="Not now"
        onClick={() => { localStorage.setItem(KEY, String(Date.now())); window.dispatchEvent(new Event(EVENT)); }}
        className="flex size-11 flex-none items-center justify-center rounded-full hover:bg-surface-hover"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
