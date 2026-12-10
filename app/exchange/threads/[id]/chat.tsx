"use client";

import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendChatMessage } from "./actions";

type Msg = { id: string; senderId: string; body: string; createdAt: Date | string; pending?: boolean };

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const POLL_MS = 5000;

// fixed zone so the server render and the browser agree
const time = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Perth", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});

export function Chat({ offerId, userId, otherName, initial, readOnly }: {
  offerId: string; userId: string; otherName: string; initial: Msg[]; readOnly?: string;
}) {
  const router = useRouter();
  const [live, setLive] = useState<Msg[]>([]); // pushed by Pusher, may repeat what the server already rendered
  const messages = useMemo(() => {
    const byId = new Map([...initial, ...live].map((m) => [m.id, m]));
    return [...byId.values()].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  }, [initial, live]);
  const [shown, addPending] = useOptimistic(messages, (list, m: Msg) => [...list, m]);
  const [sending, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [shown.length]);

  useEffect(() => {
    if (KEY && CLUSTER) {
      let client: import("pusher-js").default | undefined;
      let gone = false;
      import("pusher-js").then(({ default: Pusher }) => {
        if (gone) return;
        client = new Pusher(KEY, { cluster: CLUSTER, channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" } });
        const channel = client.subscribe(`private-thread-${offerId}`);
        channel.bind("new-message", (m: Msg) => setLive((prev) => [...prev, m]));
        // messages sent between the server render and this subscription were never pushed here: re-fetch once
        channel.bind("pusher:subscription_succeeded", () => router.refresh());
      });
      return () => {
        gone = true;
        client?.unsubscribe(`private-thread-${offerId}`);
        client?.disconnect();
      };
    }
    // no Pusher keys: re-fetch the server-rendered history while the tab is visible
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [offerId, router]);

  function send(e?: { preventDefault(): void }) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setError(null);
    setDraft("");
    startTransition(async () => {
      addPending({ id: `pending-${Date.now()}`, senderId: userId, body: text, createdAt: new Date(), pending: true });
      const err = await sendChatMessage(offerId, text);
      if (err) {
        setError(err);
        setDraft(text);
      }
    });
  }

  return (
    <>
      <div ref={logRef} role="log" aria-live="polite" aria-label={`Conversation with ${otherName}`}
        className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-card px-4 py-4.5">
        <p className="max-w-[90%] self-center rounded-lg bg-line px-3 py-1.5 text-center font-mono text-[11px] text-muted">
          Offer accepted. Share the exact pickup point here. Payment is between you and the other member.
        </p>
        {shown.map((m) => {
          const mine = m.senderId === userId;
          return (
            <div key={m.id} className={`max-w-[78%] ${mine ? "self-end text-right" : "self-start"} ${m.pending ? "opacity-60" : ""}`}>
              <p className={`px-3.5 py-2.5 text-left text-[14.5px] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${
                mine ? "rounded-[14px_14px_4px_14px] bg-navy text-white" : "rounded-[14px_14px_14px_4px] border border-line bg-white"}`}>
                {m.body}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                <span className="sr-only">{mine ? "You" : otherName}, </span>
                {m.pending ? "Sending…" : time.format(new Date(m.createdAt))}
              </p>
            </div>
          );
        })}
      </div>
      {readOnly ? (
        <p className="border-t border-line bg-white p-4 text-center text-sm text-muted">{readOnly}</p>
      ) : <form onSubmit={send} className="border-t border-line bg-white p-3">
        <p id="chat-error" className="field-error mb-1 empty:hidden" aria-live="polite">{error}</p>
        <div className="flex gap-2">
          <label htmlFor="chat-draft" className="sr-only">Message {otherName}</label>
          <textarea
            id="chat-draft" rows={1} maxLength={2000} value={draft} placeholder="Write a message…"
            aria-describedby="chat-error" aria-invalid={!!error}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
            }}
            className="max-h-32 min-h-12 flex-1 resize-none rounded-card border border-line bg-[#f2f1ec] px-3.5 py-3 text-[14.5px] focus:outline-2 focus:outline-navy"
          />
          <button type="submit" disabled={sending || !draft.trim()} aria-label="Send"
            className="w-12 flex-none rounded-card bg-navy text-lg text-white disabled:opacity-50">↑</button>
        </div>
      </form>}
    </>
  );
}
