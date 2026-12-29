import { betterAuth } from "better-auth";
import { after } from "next/server";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { validateMember } from "@/lib/member";
import { findSuburb } from "@/lib/suburbs";
import { sendTemplate } from "@/lib/email";
import { checkInvite, normaliseCode } from "@/lib/invites";
import { TERMS_VERSION } from "@/lib/terms";

export const LICENCE_TAKEN = "This licence number is already registered. Contact support if this is your licence.";

const SIGNUP_ONLY = ["phone", "licenceNumber", "licenceState", "homeRegion", "homeSuburb", "inviteCode", "termsVersion"];

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // shortcut: verification email is sent but not required yet; set requireEmailVerification once
  // register shows a "check your email" step (signUp then returns no session, so /licence would bounce)
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
    // runs via backgroundTasks below: an unknown email skips the send, so awaiting would leak which emails exist via timing
    sendResetPassword: async ({ user, url, token }) => {
      console.info("reset email sent", await sendTemplate(user.email, "reset-password", { NAME: user.name, RESET_URL: url }, `reset/${token}`));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    // runs via backgroundTasks below: never block or fail sign-up on the email send
    sendVerificationEmail: async ({ user, url, token }) => {
      console.info("verify email sent", await sendTemplate(user.email, "verify-email", { NAME: user.name, VERIFY_URL: url }, `verify/${token.slice(-43)}`));
    },
  },
  user: {
    additionalFields: {
      phone: { type: "string", required: true },
      licenceNumber: { type: "string", required: true, unique: true },
      licenceState: { type: "string", required: true },
      homeRegion: { type: "string", required: true },
      homeSuburb: { type: "string", required: false },
      // input: false — derived from homeSuburb server-side, so the map can't be spoofed
      homeLat: { type: "number", required: false, input: false },
      homeLng: { type: "number", required: false, input: false },
      trade: { type: "string", required: false, defaultValue: "electrical", input: false },
      // input: false — members can never set their own verification status
      verificationStatus: { type: "string", required: false, defaultValue: "pending", input: false },
      // checked in the create hook; the unique column makes each code single-use
      inviteCode: { type: "string", required: false },
      termsVersion: { type: "string", required: false },
      termsAcceptedAt: { type: "date", required: false, input: false },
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
          // sign-up is open; a code is optional, but one that is given must be valid
          const inviteCode = normaliseCode(u.inviteCode) || null; // null, not "": the column is unique
          const inviteError = inviteCode && await checkInvite(inviteCode);
          if (inviteError) throw new APIError("BAD_REQUEST", { code: "INVITE_INVALID", message: inviteError });
          if (u.termsVersion !== TERMS_VERSION) {
            throw new APIError("BAD_REQUEST", { code: "TERMS_REQUIRED", message: "Agree to the terms and privacy policy to join." });
          }
          const s = findSuburb(v.data.homeSuburb);
          return {
            data: {
              ...u, ...v.data, inviteCode, termsAcceptedAt: new Date(),
              homeLat: s?.lat ?? null, homeLng: s?.lng ?? null,
            },
          };
        },
      },
      // input:false would also block sign-up, so lock these on the member's own /update-user instead;
      // the app changes them with direct db writes (setHomeSuburb), which skip these hooks
      update: {
        before: async (u, ctx) => {
          if (ctx?.path !== "/update-user") return;
          const locked = SIGNUP_ONLY.filter((k) => k in u);
          if (locked.length) throw new APIError("BAD_REQUEST", { code: "FIELD_NOT_ALLOWED", message: `${locked.join(", ")} can't be changed here.` });
        },
      },
    },
  },
  // Vercel stops the function once the response is sent, so a bare unawaited promise can be dropped;
  // after() keeps it alive. Outside a request (tests, scripts) after() throws; the promise is already running, so let it finish.
  advanced: {
    backgroundTasks: {
      handler: (p) => {
        try {
          after(p);
        } catch {
          void p;
        }
      },
    },
  },
  plugins: [admin({ defaultRole: "member" }), nextCookies()],
});
