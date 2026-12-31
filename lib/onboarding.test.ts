import { expect, test } from "vitest";
import { onboardingSteps } from "@/lib/onboarding";

const none = { licence: false, suburb: false, photo: false, traded: false, dismissed: false };

test("a new member sees every step, none done; push is coming soon", () => {
  const o = onboardingSteps(none)!;
  expect(o.steps.map((s) => s.key)).toEqual(["licence", "suburb", "photo", "push", "trade"]);
  expect([o.done, o.total]).toEqual([0, 5]);
  expect(o.steps.find((s) => s.key === "push")).toMatchObject({ soon: true, done: false });
  expect(o.steps.find((s) => s.key === "licence")?.href).toBe("/licence");
});

test("steps tick from data and the card hides once the required ones are done", () => {
  expect(onboardingSteps({ ...none, licence: true, suburb: true })?.done).toBe(2);
  // photo is optional and push isn't built yet: neither keeps the card up
  expect(onboardingSteps({ ...none, licence: true, suburb: true, traded: true })).toBeNull();
});

test("Hide dismisses it for good", () => {
  expect(onboardingSteps({ ...none, dismissed: true })).toBeNull();
});
