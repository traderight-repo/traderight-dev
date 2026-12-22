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
