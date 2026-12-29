"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * A date shown in the viewer's own time zone. Members are Australia-wide, so the server can't know the zone:
 * the server render and hydration use Australia/Perth, then the browser re-renders in its own zone.
 */
export function LocalTime({ date, options }: { date: Date | string; options: Intl.DateTimeFormatOptions }) {
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const d = new Date(date);
  const text = d.toLocaleString("en-AU", inBrowser ? options : { ...options, timeZone: "Australia/Perth" });
  return <time dateTime={d.toISOString()}>{text}</time>;
}

const ago = (d: Date) => {
  const min = Math.floor((Date.now() - +d) / 60_000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  if (min < 1440) return `${Math.floor(min / 60)}h`;
  if (min < 10_080) return `${Math.floor(min / 1440)}d`;
  if (min < 40_320) return `${Math.floor(min / 10_080)}w`;
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};

/** Messenger-style short age ("3h", "2d"). Server render and hydration show the Perth date, then the browser swaps in the age. */
export function RelativeTime({ date }: { date: Date | string }) {
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const d = new Date(date);
  const text = inBrowser ? ago(d) : d.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Perth" });
  return <time dateTime={d.toISOString()}>{text}</time>;
}
