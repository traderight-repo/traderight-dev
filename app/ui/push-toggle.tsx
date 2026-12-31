"use client";

import { type ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
type State = "loading" | "unsupported" | "install" | "denied" | "off" | "on" | "busy";

// applicationServerKey wants the raw bytes of the base64url VAPID key
const keyBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function current(): Promise<State> {
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (iOS && !(navigator as { standalone?: boolean }).standalone) return "install";
  if (!KEY || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ? "on" : "off";
}

/** "Turn on notifications" for this browser: registers /sw.js, subscribes, and saves it via /api/push/subscribe. */
export function PushToggle({ className = "", icon }: { className?: string; icon?: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<State>("loading");
  useEffect(() => {
    current().then(setState, () => setState("unsupported"));
  }, []);

  async function toggle() {
    const was = state;
    setState("busy");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (was === "on") {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
          await sub.unsubscribe();
        }
      } else {
        if ((await Notification.requestPermission()) !== "granted") return setState(await current());
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) });
        const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });
        if (!res.ok) await sub.unsubscribe(); // not saved: don't leave the browser thinking it's on
      }
      router.refresh(); // ticks the Get started step
    } catch (e) {
      console.error("push toggle failed", e);
    }
    setState(await current().catch(() => "unsupported" as const));
  }

  if (state === "loading" || state === "unsupported") return null;
  if (state === "install") return <p className="px-2 py-1 text-sm text-muted">To get notifications on iPhone: tap Share → Add to Home Screen, then open TradeExchange from your Home Screen.</p>;
  if (state === "denied") return <p className="px-2 py-1 text-sm text-muted">Notifications are blocked. Allow them for this site in your browser settings.</p>;
  return (
    <button type="button" onClick={toggle} disabled={state === "busy"} aria-pressed={state === "on"} className={className}>
      {icon}
      <span className="flex-1">{state === "on" ? "Notifications on — tap to turn off" : state === "busy" ? "One sec…" : "Turn on notifications"}</span>
    </button>
  );
}
