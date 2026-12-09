import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // shortcut: email verification not required yet, turn on in Task 8 once Resend is wired
  emailAndPassword: { enabled: true },
  user: {
    additionalFields: {
      phone: { type: "string", required: true },
      licenceNumber: { type: "string", required: true, unique: true },
      licenceState: { type: "string", required: true },
      homeRegion: { type: "string", required: true },
      trade: { type: "string", required: false, defaultValue: "electrical", input: false },
      // input: false — members can never set their own verification status
      verificationStatus: { type: "string", required: false, defaultValue: "pending", input: false },
    },
  },
  plugins: [admin({ defaultRole: "member" }), nextCookies()],
});
