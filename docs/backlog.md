# Backlog

The single place for open work: bugs, development tasks, product work and owner actions. Updated 2026-12-22.

UX redesign (Facebook-style patterns, P0–P2): see [ux-facebook-backlog.md](ux-facebook-backlog.md).

## Bugs (live QA, 2026-12-22)
Severity: S1 data loss or exposure; S2 broken with a workaround; S3 cosmetic or polish.

**Fixed 2026-12-22 (security)**
- [x] S1 HIGH: members could rewrite licence and profile fields via `/api/auth/update-user`.
- [x] S2: unescaped member text in emails.
- [x] S2: pickup suburb was free text.
- [x] S2: no security headers.
- [x] S2: licence page crashed on files over 4.5 MB or ones that can't be decoded.

**Fixed 2026-12-22 (member UI)**
- [x] S2: times hard-coded to Perth for members.
- [x] S3: wrong "buyer chose another offer" text when the buyer closes a request.
- [x] S3: unstyled 404 page.
- [x] S3: empty page-2 message.
- [x] S3: iOS zoom on inputs under 16px.
- [x] S3: tap targets under 44px.
- [x] S3: map traps scrolling.
- [x] S3: thread message box below the fold.
- [x] S3: terms label spacing.
- [x] S3: same page title everywhere.
- [x] S3: suburb lookup on every keystroke.
- [x] S3: dead suburb pill.

**Fixed 2026-12-22 (admin and data)**
- [x] S2: metrics not grouped by state.
- [x] S2: QA accounts counted in metrics.
- [x] S2: withdrawn invites counted in metrics.
- [x] S2: expiry-date rules: today rejected, wrong "Decline it" text, no upper bound.
- [x] S3: message shown to the admin who loses a review race.
- [x] S3: admin form clears typed values on error.
- [x] S3: decline copy missing a full stop.
- [x] S3: admin search treats `%` and `_` as wildcards.
- [x] S2: a suspended pending member keeps their licence photo.
- [x] S2: Darwin 0800 missing; junk localities ("North Pole VIC 9999", PO boxes).

**Still open**
- [ ] S2: sign-up reveals that an email exists (fix with email verification).
- [ ] S3: `server-only` package not installed for `lib/suburbs.ts` and `lib/au-localities.ts`.
- [ ] S3: exchange status doesn't update until reload.
- [ ] S3: double-submit at machine speed makes duplicate feedback.
- [x] S2: request photos are public by URL, but the copy says only verified members can see them. Photos and avatars now live in the private Blob store and are served through `/api/photos/*` to verified members only; `scripts/privatise-photos.mjs` moves existing ones (run it on production with `--apply` after deploy).
- [ ] S3: seller can't re-offer after a request is reopened (decide if intended).
- [ ] S2: request photo form may have the same over-4.5 MB crash.

## Development tasks
From `docs/open-beta-tasks.md` parts 2, 4 and 5.
- [ ] Email verification, with a "check your email" step and a resend button.
- [ ] Cloudflare Turnstile on register, plus a sign-up rate limit.
- [ ] Client-side Blob uploads (licence and request photos over 4 MB).
- [ ] Sentry source maps.
- [ ] Re-accept gate when the terms change.
- [ ] Let a member whose licence lapses mid-exchange finish it.
- [ ] Playwright on a TEST-DB preview, and a phone pass.
- [ ] Split the database: dev, `npm test` and Preview all use the production Neon endpoint (`ep-icy-dream`), so tests and local dev write to live data and migrations land on prod immediately. Create a Neon dev branch, then point `.env.local` and Vercel Preview `DATABASE_URL`/`DATABASE_URL_UNPOOLED` at it. Production keeps the main branch, and migrations get run on production as an explicit step.
- [ ] Drop the `waitlist` table (production `waitlist` still holds 3 people's details) and the unused `pilot-invite` template. Needs a separate yes.

## Product backlog
- [ ] Landing page on traderight.io, with Join → `/register`.
- [ ] Help or contact page.
- [ ] Account deletion and data export.
- [ ] Success targets in `/admin/metrics`.
- [ ] Per-state licence checking process (WA, NSW, Vic, Qld, SA, Tas, ACT, NT registers).
- [ ] More admins for a national queue (48h target).
- [ ] Paid plan sizing: Resend, Pusher, Neon, Vercel.
- [ ] Legal entity, and terms and privacy reviewed for all of Australia.
- [ ] Launch-week watch: Sentry, queue length, bounces.

## Ops / owner actions
- [x] Resend domain `mail.traderight.io` is verified (2026-12-22). `EMAIL_FROM=TradeRight <noreply@mail.traderight.io>` set in Vercel Production + Preview (2026-12-29, see `ship-ux-facebook-p0.md`; confirmed 2026-12-31). `.env.local` still uses Resend's test sender.
- [x] `CRON_SECRET` set in Vercel 2026-12-22. It takes effect at the next deploy.
- [ ] Sentry DSN (`NEXT_PUBLIC_SENTRY_DSN`) missing, plus an alert.
- [ ] Turn on Neon point-in-time restore.
- [ ] Delete QA test data: `qa1222` accounts, "QA TEST 1222" requests, threads, report and feedback, invite `LN9S9ATZ`, and smoke/test accounts.
- [ ] Rotate the shared test password.
- [x] Web Push: set (2026-12-31) `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel (Production + Preview; same pair as `.env.local` or a fresh one from `npx web-push generate-vapid-keys`). Push uses `EMAIL_FROM` as its contact address.
- Open sign-up, onboarding card and Web Push for offers/messages: see [onboarding-push.plan.md](onboarding-push.plan.md).
