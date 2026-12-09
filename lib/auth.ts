import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { validateMember } from "@/lib/member";
import { sendTemplate } from "@/lib/email";

export const LICENCE_TAKEN = "This licence number is already registered. Contact support if this is your licence.";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // shortcut: verification email is sent but not required yet; set requireEmailVerification once
  // register shows a "check your email" step (signUp then returns no session, so /licence would bounce)
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
    // not awaited: an unknown email skips the send, so awaiting would leak which emails exist via timing
    sendResetPassword: async ({ user, url, token }) => {
      sendTemplate(user.email, "reset-password", { NAME: user.name, RESET_URL: url }, `reset/${token}`)
        .then((id) => console.info("reset email sent", id))
        .catch((e) => console.error(e));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    // not awaited: never block or fail sign-up on the email send
    sendVerificationEmail: async ({ user, url, token }) => {
      sendTemplate(user.email, "verify-email", { NAME: user.name, VERIFY_URL: url }, `verify/${token.slice(-43)}`)
        .then((id) => console.info("verify email sent", id))
        .catch((e) => console.error(e));
    },
  },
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
