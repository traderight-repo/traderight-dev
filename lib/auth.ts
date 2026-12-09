import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { validateMember } from "@/lib/member";

export const LICENCE_TAKEN = "This licence number is already registered. Contact support if this is your licence.";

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
  databaseHooks: {
    user: {
      create: {
        // trust boundary: /api/auth/sign-up/email is public, so validate here, not only in the form
        before: async (u) => {
          const v = validateMember(u);
          if (!v.ok) throw new APIError("BAD_REQUEST", { code: "INVALID_MEMBER", message: Object.values(v.errors)[0] });
          const taken = await db.select({ id: schema.user.id }).from(schema.user)
            .where(eq(schema.user.licenceNumber, v.data.licenceNumber)).limit(1);
          if (taken.length) throw new APIError("BAD_REQUEST", { code: "LICENCE_TAKEN", message: LICENCE_TAKEN });
          return { data: { ...u, ...v.data } };
        },
      },
    },
  },
  plugins: [admin({ defaultRole: "member" }), nextCookies()],
});
