/** Same-origin path only: the href arrives from a client form, so never redirect off-site. */
export function safeHref(href: unknown): string {
  return typeof href === "string" && /^\/(?![/\\])[^\\]*$/.test(href) ? href : "/exchange/notifications";
}

const rtf = new Intl.RelativeTimeFormat("en-AU", { numeric: "auto", style: "short" });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [["minute", 60], ["hour", 60], ["day", 24], ["week", 7], ["month", 4.35], ["year", 12]];

/** "5 min. ago", "yesterday", … Rendered on the server only, so no hydration drift. */
export function timeAgo(date: Date | string, now = Date.now()): string {
  let v = (new Date(date).getTime() - now) / 1000;
  if (v > -60) return "just now";
  let i = 0;
  for (; i < STEPS.length - 1; i++) {
    v /= STEPS[i][1];
    if (Math.abs(v) < STEPS[i + 1][1]) break;
  }
  if (i === STEPS.length - 1) v /= STEPS[i][1];
  return rtf.format(Math.round(v), STEPS[i][0]);
}
