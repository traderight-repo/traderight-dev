# Open beta: remaining tasks

> Live tracker: `docs/backlog.md` (bugs, open tasks, owner actions). This file is the original plan list.

Goal: anyone in Australia can sign up and use TradeRight. This list comes from Step 3 of
`docs/open-beta.plan.md`.

Already built on branch `open-signup` (merged to main):
- [x] Open sign-up: no invite code needed (`lib/auth.ts`, `app/register/`).
- [x] Waitlist removed from register and admin (`app/register/`, `lib/invites.ts`, `app/admin/invites/`).

**Email fact (2026-12-14):** Resend's test sender refused `mytraderight+seller@gmail.com`. It only delivers to
`mytraderight@gmail.com` exactly. Until a domain is verified in Resend, no other member gets any email.

## 1. Blockers you own (no code)
- [ ] **Top blocker: verify the domain.** Add DNS records (SPF, DKIM, DMARC) for `mail.traderight.io` on
  `traderight.io`, verify it in Resend, then set `EMAIL_FROM`. Optional: `app.traderight.io`, then update
  `BETTER_AUTH_URL`. **`mail.traderight.io` verified in Resend 2026-12-22; `EMAIL_FROM` still to set.**
- [ ] Once the domain is verified, move the test accounts from `delivered+seller@resend.dev` and
  `delivered+buyer@resend.dev` to `mytraderight+seller@gmail.com` and `mytraderight+buyer@gmail.com`. Update
  `~/traderight-test-logins.txt`.
- [ ] Settle the legal entity (PRD open question; `lib/terms.ts` shortcut).
- [ ] Get terms and privacy reviewed for all of Australia: Privacy Act and APPs, Spam Act, Australian Consumer Law.
  Replace the placeholder text in `app/terms/page.tsx` and `app/privacy/page.tsx`, then bump `TERMS_VERSION`
  (`lib/terms.ts`).
- [ ] Decide how admins check licences in each state: WA, NSW, Vic, Qld, SA, Tas, ACT and NT registers.
- [ ] Add more admins for a national queue (48h target).
- [ ] Vercel settings: `CRON_SECRET` (set 2026-12-22, live at next deploy); `NEXT_PUBLIC_SENTRY_DSN` plus an alert; turn on Neon point-in-time restore.
- [ ] Choose paid plan sizes: Resend, Pusher, Neon, Vercel.
- [ ] Clean up test data before opening: delete the test accounts, the "solo test" invite codes and
  `~/traderight-test-logins.txt`.

## 2. Code: safe open sign-up (M5)
- [ ] Require email verification, with a "check your email" step and a resend button (`lib/auth.ts:19`). Needs the
  domain.
- [ ] Bot protection on register: Cloudflare Turnstile (`app/register/`), plus a better-auth sign-up rate limit
  (`lib/auth.ts`).
- [x] Check status in the WHERE for admin review, so two admins can't act at once (`lib/admin.ts:39`).

## 3. Code: Australia-wide (M6, biggest job)
- [x] Suburbs: all Australian localities (suburb, state, postcode, centroid), searched on the server. Replaces the
  Perth list (`lib/suburbs.ts`).
- [ ] Drop the Perth `HOME_REGIONS` (`lib/member.ts:4`) and group by state in metrics and admin (`lib/metrics.ts`,
  `app/admin/page.tsx`, `app/admin/users/[id]/page.tsx`). The nearby search is already distance-based.
  (Not actually done: metrics still not grouped by state; fix in progress on `fix-admin`.)
- [x] Licence state from the suburb; per-state licence-number formats (done as a loose national rule; per-state formats still unconfirmed) (`lib/member.ts:37,42`).
- [x] Time zones: `perthToday` (`lib/admin.ts:87`) → the member's state time zone, or one documented national zone. (Kept Perth on purpose: the latest zone, so nothing expires early.)
- [x] Copy: remove "Perth pilot" and "WA only" wording from pages (`app/`) and Resend templates
  (`docs/email-templates.md`).
- [x] ~~Migration~~ Not needed (no schema change); existing members' regions set to WA in production 2026-12-14. Was: Migration: `state` and `postcode` on `user` (`db/schema.ts`), existing members backfilled as WA. Production
  only after asking.
- [ ] Optional: drop the `waitlist` table and the unused `pilot-invite` template. Needs a separate yes.

## 4. Code: scale
- [x] Paginate open requests (`lib/exchange.ts:415`).
- [ ] Client-side Blob uploads if the 4 MB limit is hit (`lib/verification.ts:6`).
- [ ] Sentry source maps (`next.config.ts`).
- [ ] A re-accept gate when the terms change (`lib/terms.ts`).
- [ ] Let a member whose licence lapses mid-exchange finish it (`lib/licence-expiry.ts`, `lib/exchange.ts`).

## 5. Product and operations
- [ ] Public landing page on traderight.io, with Join → `/register`.
- [ ] Help page or contact email.
- [ ] Account deletion and data export (privacy law).
- [ ] Success targets in `/admin/metrics` (`app/admin/metrics/`).
- [ ] Playwright on a TEST-DB preview, and a phone pass.
- [ ] Launch-week watch: Sentry, queue length, bounces.

## Suggested order
1. Part 1 and part 3 in parallel (part 1 is waiting on others; part 3 is the biggest code job).
2. Part 2 (email verification needs the domain from part 1).
3. Part 4.
4. Part 5.
