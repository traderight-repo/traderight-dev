import { expect, test } from "vitest";
import { landingFor, memberAllowed } from "@/lib/access";

test.each([
  [null, "/sign-in"],
  [{ role: "member", verificationStatus: "pending" }, "/exchange"],
  [{ role: "member", verificationStatus: "declined" }, "/licence"],
  [{ role: "member", verificationStatus: "verified" }, "/exchange"],
  [{ role: "member", verificationStatus: "suspended" }, "/suspended"],
  [{ role: "admin", verificationStatus: "pending" }, "/admin"],
])("%o lands on %s", (user, path) => {
  expect(landingFor(user)).toBe(path);
});

test("only admins land on /admin", () => {
  for (const verificationStatus of ["pending", "declined", "verified", "suspended"]) {
    expect(landingFor({ role: "member", verificationStatus })).not.toBe("/admin");
    expect(landingFor({ role: null, verificationStatus })).not.toBe("/admin");
  }
});

test("the licence page admits pending and declined members only", () => {
  const licence = ["pending", "declined"];
  expect(["pending", "declined", "verified", "suspended"].map((verificationStatus) => memberAllowed({ role: "member", verificationStatus }, licence)))
    .toEqual([true, true, false, false]);
  expect(memberAllowed({ role: "admin", verificationStatus: "pending" }, licence)).toBe(false);
  expect(memberAllowed(null, licence)).toBe(false);
});
