import { afterAll, expect, test } from "vitest";
import { eq, like } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema";

const run = Date.now();
const body = (n: string) => ({
  email: `test+${run}-${n}@traderight.test`,
  password: "correct-horse-battery",
  name: "Test Sparky",
  phone: "0400000000",
  licenceNumber: `EW${run}${n}`,
  licenceState: "WA",
  homeRegion: "Perth",
});
const find = async (n: string) =>
  (await db.select().from(user).where(eq(user.email, body(n).email)))[0];

afterAll(() => db.delete(user).where(like(user.email, `test+${run}-%`)));

test("sign-up creates a pending member", async () => {
  await auth.api.signUpEmail({ body: body("a") });
  const row = await find("a");
  expect(row.verificationStatus).toBe("pending");
  expect(row.role).toBe("member");
});

test("sign-up cannot self-set verification status", async () => {
  const rejected = await auth.api
    // @ts-expect-error input:false field — simulating a forged request
    .signUpEmail({ body: { ...body("b"), verificationStatus: "verified" } })
    .then(() => false, () => true);
  const row = await find("b");
  expect(rejected || row?.verificationStatus === "pending").toBe(true);
});
