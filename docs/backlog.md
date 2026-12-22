# Backlog

The single place for open work: bugs, development tasks, product work and owner actions. Updated 2026-12-22.

## Bugs (live QA, 2026-12-22)
Severity: S1 data loss or exposure; S2 broken with a workaround; S3 cosmetic or polish.

**Fixed on `fix-security` (pending merge)**
- [ ] S1 HIGH: members could rewrite licence and profile fields via `/api/auth/update-user`.
- [ ] S2: unescaped member text in emails.
- [ ] S2: pickup suburb was free text.
- [ ] S2: no security headers.
- [ ] S2: licence page crashed on files over 4.5 MB or ones that can't be decoded.

**Fixed on `fix-ui` (pending merge)**
- [ ] S2: times hard-coded to Perth for members.
- [ ] S3: wrong "buyer chose another offer" text when the buyer closes a request.
- [ ] S3: unstyled 404 page.
- [ ] S3: empty page-2 message.
- [ ] S3: iOS zoom on inputs under 16px.
- [ ] S3: tap targets under 44px.
- [ ] S3: map traps scrolling.
- [ ] S3: thread message box below the fold.
- [ ] S3: terms label spacing.
- [ ] S3: same page title everywhere.
- [ ] S3: suburb lookup on every keystroke.
- [ ] S3: dead suburb pill.

**In progress on `fix-admin`**
- [ ] S2: metrics not grouped by state.
- [ ] S2: QA accounts counted in metrics.
- [ ] S2: withdrawn invites counted in metrics.
- [ ] S2: expiry-date rules: today rejected, wrong "Decline it" text, no upper bound.
- [ ] S3: message shown to the admin who loses a review race.
- [ ] S3: admin form clears typed values on error.
- [ ] S3: decline copy missing a full stop.
- [ ] S3: admin search treats `%` and `_` as wildcards.
- [ ] S2: a suspended pending member keeps their licence photo.
- [ ] S2: Darwin 0800 missing; junk localities ("North Pole VIC 9999", PO boxes).

**Still open**
- [ ] S2: sign-up reveals that an email exists (fix with email verification).
- [ ] S3: `server-only` package not installed for `lib/suburbs.ts` and `lib/au-localities.ts`.
- [ ] S3: exchange status doesn't update until reload.
- [ ] S3: double-submit at machine speed makes duplicate feedback.
- [ ] S2: request photos are public by URL, but the copy says only verified members can see them.
- [ ] S3: seller can't re-offer after a request is reopened (decide if intended).
- [ ] S2: request photo form may have the same over-4.5 MB crash.
- [ ] S2: email escaping turns `&` into `&amp;` in reset and verify URLs (check the plain-text templates).

## Development tasks
From `docs/open-beta-tasks.md` parts 2, 4 and 5.
- [ ] Email verification, with a "check your email" step and a resend button.
- [ ] Cloudflare Turnstile on register, plus a sign-up rate limit.
- [ ] Client-side Blob uploads (licence and request photos over 4 MB).
- [ ] Sentry source maps.
- [ ] Re-accept gate when the terms change.
- [ ] Let a member whose licence lapses mid-exchange finish it.
- [ ] Playwright on a TEST-DB preview, and a phone pass.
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
- [ ] Resend domain `mail.traderight.io` is verified (2026-12-22). Set `EMAIL_FROM` in Vercel to an address on it; it is still Resend's test sender.
- [x] `CRON_SECRET` set in Vercel 2026-12-22. It takes effect at the next deploy.
- [ ] Sentry DSN (`NEXT_PUBLIC_SENTRY_DSN`) missing, plus an alert.
- [ ] Turn on Neon point-in-time restore.
- [ ] Delete QA test data: `qa1222` accounts, "QA TEST 1222" requests, threads, report and feedback, invite `LN9S9ATZ`, and smoke/test accounts.
- [ ] Rotate the shared test password.
