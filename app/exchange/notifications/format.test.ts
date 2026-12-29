import { expect, test } from "vitest";
import { safeHref, timeAgo } from "./format";

test("safeHref keeps same-origin paths and drops everything else", () => {
  expect(safeHref("/exchange/threads/abc")).toBe("/exchange/threads/abc");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", null, 3]) {
    expect(safeHref(bad)).toBe("/exchange/notifications");
  }
});

test("timeAgo picks the largest sensible unit", () => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  expect(timeAgo(new Date(now - 20_000), now)).toBe("just now");
  expect(timeAgo(new Date(now - 5 * 60_000), now)).toMatch(/5 min/);
  expect(timeAgo(new Date(now - 3 * 3600_000), now)).toMatch(/3 hr/);
  expect(timeAgo(new Date(now - 24 * 3600_000), now)).toBe("yesterday");
  expect(timeAgo(new Date(now - 14 * 86400_000), now)).toMatch(/2 wk/);
  expect(timeAgo(new Date(now - 800 * 86400_000), now)).toMatch(/2 yr/);
});
