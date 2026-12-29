"use client";

import { useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SendHorizontal } from "lucide-react";
import { Avatar } from "../../../ui";
import { LocalTime } from "../../../ui/local-time";
import { markReadAction, sendChatMessage } from "./actions";

type Msg = { id: string; senderId: string; body: string; createdAt: Date | string; pending?: boolean };

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const POLL_MS = 5000;
const GAP_MS = 15 * 60_000; // a time separator only after a pause this long; it also breaks a sender's group

const TIME: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };

export function Chat({ offerId, userId, otherName, otherImage, initial, seenByOther, readOnly }: {
  offerId: string; userId: string; otherName: string; otherImage?: string | null; initial: Msg[]; seenByOther?: boolean; readOnly?: string;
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

  // pushed messages skip the server render that marks the thread read: mark it once they're actually seen
  const unread = useRef(false);
  const markIfVisible = useEffectEvent(() => {
    if (!unread.current || document.visibilityState !== "visible") return;
    unread.current = false;
    markReadAction(offerId).catch(() => {}); // best effort: the next page load marks it anyway
  });
  useEffect(() => {
    const onVisible = () => markIfVisible();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (KEY && CLUSTER) {
      let client: import("pusher-js").default | undefined;
      let gone = false;
      import("pusher-js").then(({ default: Pusher }) => {
        if (gone) return;
        client = new Pusher(KEY, { cluster: CLUSTER, channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" } });
        const channel = client.subscribe(`private-thread-${offerId}`);
        channel.bind("new-message", (m: Msg) => {
          setLive((prev) => [...prev, m]);
          if (m.senderId !== userId) unread.current = true;
          markIfVisible();
        });
        // messages sent between the server render and this subscription were never pushed here: re-fetch once
        channel.bind("pusher:subscription_succeeded", () => router.refresh());
      });
      return () => {
        gone = true;
        client?.unsubscribe(`private-thread-${offerId}`);
        client?.disconnect();
      };
    }
    // no Pusher keys (each refresh re-renders the page, which marks the thread read): re-fetch the server-rendered history while the tab is visible
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [offerId, router, userId]);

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

  const at = (m?: Msg) => (m ? +new Date(m.createdAt) : NaN);
  const lastMine = shown.findLast((m) => m.senderId === userId);

  return (
    <>
      <div ref={logRef} role="log" aria-live="polite" aria-label={`Conversation with ${otherName}`}
        className="flex max-h-[min(55dvh,520px)] min-h-40 flex-col overflow-y-auto px-3 py-3">
        <p className="max-w-[90%] self-center rounded-[18px] bg-secondary px-3 py-1.5 text-center text-xs text-muted">
          Offer accepted. Share the exact pickup point here. Payment is between you and the other member.
        </p>
        {shown.map((m, i) => {
          const mine = m.senderId === userId;
          const prev = shown[i - 1], next = shown[i + 1];
          const pause = !prev || at(m) - at(prev) > GAP_MS;
          const groupStart = pause || prev.senderId !== m.senderId;
          const groupEnd = !next || next.senderId !== m.senderId || at(next) - at(m) > GAP_MS;
          return (
            <div key={m.id} className="flex flex-col">
              {pause && (
                <p className="mt-3 mb-1 self-center text-xs text-muted"><LocalTime date={m.createdAt} options={TIME} /></p>
              )}
              <div className={`flex items-end gap-2 ${groupStart ? "mt-2" : "mt-0.5"} ${mine ? "justify-end" : ""} ${m.pending ? "opacity-60" : ""}`}>
                {!mine && (groupEnd ? <Avatar name={otherName} src={otherImage} size={28} /> : <span aria-hidden className="w-7 flex-none" />)}
                <p className={`max-w-[75%] rounded-[18px] px-3 py-2 text-[15px] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${
                  mine ? "bg-navy text-white" : "bg-secondary"}`}>
                  <span className="sr-only">{mine ? "You" : otherName}: </span>
                  {m.body}
                </p>
              </div>
              {m.pending ? <p className="mt-0.5 self-end text-xs text-muted">Sending…</p>
                : m === lastMine && seenByOther && <p className="mt-0.5 self-end text-xs text-muted">Seen</p>}
            </div>
          );
        })}
      </div>
      {readOnly ? (
        <p className="border-t border-line p-4 text-center text-sm text-muted">{readOnly}</p>
      ) : <form onSubmit={send} className="border-t border-line p-2">
        <p id="chat-error" className="field-error mb-1 px-2 empty:hidden" aria-live="polite">{error}</p>
        <div className="flex items-end gap-1">
          <label htmlFor="chat-draft" className="sr-only">Message {otherName}</label>
          <textarea
            id="chat-draft" rows={1} maxLength={2000} value={draft} placeholder="Write a message…"
            aria-describedby="chat-error" aria-invalid={!!error}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
            }}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-[20px] bg-secondary px-4 py-2 text-base focus:outline-2 focus:outline-navy"
          />
          <button type="submit" disabled={sending || !draft.trim()} aria-label="Send"
            className="flex size-11 flex-none items-center justify-center rounded-full text-navy hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-navy disabled:opacity-40">
            <SendHorizontal aria-hidden className="size-5" />
          </button>
        </div>
      </form>}
    </>
  );
}
