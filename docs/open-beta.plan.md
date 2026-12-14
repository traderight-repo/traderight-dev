# Open beta: open sign-up, no waitlist, Gmail test accounts, task list

## Context
Today the app is an invite-only pilot for WA electricians in Perth. It's live on https://traderight-dev.vercel.app
(main `fe76527`). The user wants an **open beta that anyone in Australia can join**. Decisions (2026-12-14):
- Anyone signs up from the URL, with no invite code.
- Remove the waitlist entirely.
- Test accounts become `mytraderight+seller@gmail.com` / `mytraderight+buyer@gmail.com`, so the user can read their
  emails.
- Write the full remaining-task list for the open beta.

## Step 1: check the Gmail test addresses can get mail (before changing anything)
The Resend sandbox sender only delivers to the account owner's address, and may refuse `+seller` variants.
- Send one template through the app key to `mytraderight+seller@gmail.com`.
  - **If accepted:** change the test accounts' emails in production:
    `update "user" set email = … where email = 'delivered+seller@resend.dev'` (and the same for the buyer).
    Update `~/traderight-test-logins.txt`.
  - **If refused:** emails to these accounts need the verified domain first (task 1.3). Tell the user, and keep the
    current addresses.

## Step 2: code (branch `open-signup`, then merge to main)
- **Remove the waitlist:**
  - `WaitlistForm` and `waitlistAction` (`app/register/form.tsx`, `actions.ts`).
  - `joinWaitlist` and `inviteFromWaitlist` (`lib/invites.ts`).
  - The waitlist table and `InviteSelectedForm` on `app/admin/invites/` (the codes table stays).
  - Waitlist tests in `lib/pilot.test.ts`.
  - The `pilot-invite` row in `docs/email-templates.md`. The Resend template stays, unused.
- **Open sign-up:**
  - `lib/auth.ts` create hook: an invite code is now optional. If one is given it must still be valid (so a mistyped
    link says so), and it's recorded for the funnel. With none, sign-up continues.
  - `app/register/page.tsx`: always shows the form. `?code=` still pre-fills it.
  - `app/register/actions.ts`: the pre-check only runs when a code is present.
  - The terms checkbox is unchanged.
- **Tests:**
  - Update the `lib/pilot.test.ts` invite rules: no code → allowed; bad code → refused.
  - Remove `testInvite()` spreads only where they're now pointless. Leaving them is harmless, so the shortest diff
    keeps them.
- **DB:** the `waitlist` table is left in place, unused. Dropping it is destructive and needs a separate yes, so it
  goes in the task list as optional.
- **Checks:** vitest, lint and build. Then deploy and test on production: register a new account with no code →
  sign in.

## Step 3: write `docs/open-beta-tasks.md` (linked from the PRD), committed to main

**1. Blockers you own (no code)**
1. Legal entity settled (PRD open question).
2. Terms and privacy reviewed for all of Australia: Privacy Act and APPs, Spam Act, Australian Consumer Law. Then
   bump `TERMS_VERSION`.
3. Domain:
   - `traderight.io` DNS records for `mail.traderight.io` (SPF, DKIM, DMARC) → set `EMAIL_FROM`. Until then, members
     get no emails.
   - Optional `app.traderight.io`, then update `BETTER_AUTH_URL`.
4. How admins check licences in each state: WA, NSW, Vic, Qld, SA, Tas, ACT and NT registers.
5. More admins for a national queue (48h target).
6. Vercel settings:
   - `CRON_SECRET`.
   - `NEXT_PUBLIC_SENTRY_DSN`, plus an alert.
   - Turn on Neon point-in-time restore.
7. Paid plan sizes: Resend, Pusher, Neon, Vercel.
8. Clean up test data before opening. Delete:
   - the test accounts
   - the "solo test" invite codes
   - `~/traderight-test-logins.txt`

**2. Code: safe open sign-up (M5)**
1. Require email verification, with a "check your email" step and a resend button (`lib/auth.ts:19` shortcut). It
   needs the domain.
2. Bot protection on register: Cloudflare Turnstile, plus a better-auth sign-up rate limit.
3. Status guard in the WHERE for admin review, so two admins can't act at once (`lib/admin.ts:39`).

**3. Code: Australia-wide (M6, biggest job)**
1. Suburbs: all Australian localities (suburb, state, postcode, centroid), searched on the server.
   Replaces the Perth list (`lib/suburbs.ts`).
2. Drop the Perth `HOME_REGIONS`, and group by state in metrics and admin. The nearby search is already
   distance-based.
3. Licence state from the suburb; per-state licence-number formats (`lib/member.ts:37,42`).
4. Time zones: `perthToday` → the member's state time zone, or one documented national zone.
5. Copy: remove "Perth pilot" and "WA only" wording from pages and Resend templates.
6. Migration: `state` and `postcode` on `user`, existing members backfilled as WA. Production only after asking.
7. Optional: drop the `waitlist` table and the unused `pilot-invite` template.

**4. Code: scale**
1. Paginate open requests (`lib/exchange.ts:415`).
2. Client-side Blob uploads if 4 MB is hit.
3. Sentry source maps.
4. A re-accept gate when the terms change.
5. Let a member whose licence lapses mid-exchange finish it.

**5. Product and operations**
1. Public landing page on traderight.io, with Join → `/register`.
2. Help page or contact email.
3. Account deletion and data export (privacy law).
4. Success targets in `/admin/metrics`.
5. Playwright on a TEST-DB preview, and a phone pass.
6. Launch-week watch: Sentry, queue length, bounces.

## Verification
- **Step 1:** the Resend log shows delivered, or the refusal is reported.
- **Step 2:**
  - vitest, lint and build are green.
  - On production, a new account with no code registers and signs in.
  - `/register` shows no waitlist, and `/admin/invites` shows no waitlist.
- **Step 3:** the doc is on main and the PRD links it.

## Not doing now
Parts 2–5 of the list (they're planned separately). Dropping the waitlist table (needs a separate yes).
