# Plan: TradeExchange M4 — Perth pilot

> Superseded by the open beta (`docs/open-beta.plan.md`): sign-up is open Australia-wide. Open work: `docs/backlog.md`.

## Summary
Get real verified Perth electricians onto TradeExchange in a controlled way, see every defect and complaint, and decide after 6 weeks whether the pilot worked. M4 has three parts: **launch readiness** (a small build, about 1 week), the **pilot run** (6 weeks with a weekly fix release), and the **go/no-go review**.

## User Story
As the TradeRight admin, I want to let electricians in by invite, hear their problems in one place, and see errors before members report them, so that a small Perth pilot runs safely and tells me whether TradeExchange works. As an electrician, I want to join (or join the waitlist), know the terms I'm agreeing to, and get a warning before my licence lapses.

## Metadata
- **Source PRD**: `traderight-app/docs/tradeexchange-phase-one.prd.md`, Milestone 4: Perth pilot ("real verified electricians in Perth use it; defects fixed and feedback incorporated")
- **Depends on**: M3 merged and deployed (it's uncommitted in the app repo as of 2026-12-10); M1 status in the PRD table still says in-progress, so close it out or list what's left
- **Complexity**: M (build) + operations
- **Estimated files**: ~18 (3 tables/columns migration, ~8 pages/actions, 1 cron route, 3 lib+test files, Sentry config, runbook)

## Decisions (user, 2026-12-10)
| Question | Decision |
|---|---|
| Access | **Invite + waitlist.** Registration needs an invite code. Anyone else can join a waitlist, and the admin invites from it in batches |
| Feedback | **In-app feedback form**, listed in the admin dashboard |
| Launch prep | **Terms + privacy pages, error monitoring, licence expiry, pilot runbook** (all four) |
| Duration | **6 weeks**, then the go/no-go review |

## Proposed defaults (confirm or change)
| Topic | Default | Why |
|---|---|---|
| Invite code | Single-use, one per person, expires in 14 days, admin can revoke | One code per person makes the invite → verified funnel measurable |
| Single-use enforcement | `user.invite_code` **unique** column; the auth hook checks the code exists, isn't revoked and hasn't expired | The unique index blocks a second sign-up with the same code, even two at once, with no separate "consume" step |
| Licence expiry on approve | Admin **must** enter the expiry date (read from the photo before it's purged) | Also settles the PRD open question about which verification record is kept: number + expiry + date + admin (the audit log already has the date and admin) |
| On expiry | Status → `pending`, audit action `expire` by `system`, email asking for the renewed licence | `pending` already routes to `/licence` (lib/access.ts), so re-upload and re-approval reuse the M1 flow with no new status |
| Warning | One email 30 days before expiry (`licence_expiry_warned_at` stops repeats) | |
| Error monitoring | Sentry (`@sentry/nextjs`, free tier) | Groups errors, alerts and covers client errors. A hand-rolled `onRequestError` emailer would spam and miss browser errors. This is the one new dependency |
| Feedback limit | 2,000 chars, 10 per member per day | Enforced on the server |
| Fix releases | Weekly (Tuesday); a fix for a severity-1 issue ships the same day | |

---

## Part A — Launch readiness (build)

### A1. Invites + waitlist
**Schema** (one migration with A2–A4):
- `invite`: `code` (pk, 8-char unambiguous alphabet), `email` (nullable; set when issued from the waitlist), `note`, `createdBy`, `createdAt`, `expiresAt`, `revokedAt`
- `waitlist`: `id`, `name`, `email` (unique), `phone`, `suburb`, `createdAt`, `inviteCode` (nullable fk → invite)
- `user.inviteCode` text **unique**, nullable (existing members and admins have none)

**Flow**
- `/register?code=XXXX`: the code pre-fills a field. No code, or a bad one → show the waitlist form instead.
- `lib/auth.ts` `databaseHooks.user.create.before` is the real guard (the register action can be bypassed via `/api/auth/sign-up/email`). It rejects a missing, unknown, revoked or expired code with `INVITE_INVALID`. `inviteCode` becomes a better-auth `additionalField` with `input: true`. A unique violation maps to "This invite has already been used."
- `/waitlist` is a public form with no account. Repeat emails are idempotent: show the same "you're on the list" message and don't reveal whether the email exists.
- `/admin/invites`:
  - Create N codes with a note, for seeding by hand (copy-link button)
  - Waitlist table with "Invite selected", which creates codes and emails links via `lib/email.ts` (Resend, existing idempotency pattern)
  - Revoke

**Tests**: hook rejects missing/expired/revoked/used codes; the same code can't sign up twice; waitlist duplicate email.

### A2. Feedback
- `feedback`: `id`, `userId`, `path`, `message`, `createdAt`, `doneAt`, `adminNote`
- A "Send feedback" link in the exchange layout footer → `/exchange/feedback?from=<path>` → server action (verified members only; length and daily caps)
- `/admin/feedback`: newest first, filter open/done, mark done with a note. Add a nav badge in `app/admin/shell.tsx` like the open-report count.
- Feedback stays separate from `report`. Reports target content and resolve with hide/dismiss; feedback is about the app.

### A3. Terms + privacy
- Static `/terms` and `/privacy` pages, linked in the footer and on the registration form
- Registration needs an "I agree" checkbox. `user.termsAcceptedAt` and `user.termsVersion` are set in the auth hook; reject if the checkbox is missing.
- **Content blocker**: needs the owning legal entity (PRD open question) and a lawyer's review. Must cover:
  - payment and goods are between members
  - TradeRight isn't party to the sale
  - licence photo handling and purge on verification
  - data kept (licence number, expiry, verification date)
  - review and report moderation
  - Australian Privacy Principles contact
- Draft the text in `docs/legal-drafts.md`. Don't publish until it's reviewed.

### A4. Licence expiry
- `user.licenceExpiresAt` (date), `user.licenceExpiryWarnedAt`
- Approve in `lib/admin.ts reviewMember` needs `licenceExpiresAt` as a future date. Add the date field to the approve form in `app/admin/users/[id]`. Set it in the same `db.batch` as the status.
- Backfill: the admin queue shows "N verified members have no licence expiry". The member page lets the admin set it.
  - Members verified before this change have no photo left, so ask them, or check the WA register.
- `app/api/cron/licence-expiry/route.ts`, daily in `vercel.json` (`"crons"`), guarded by `CRON_SECRET`:
  - Warn: verified, expires within 30 days, not yet warned → email, set `warnedAt`
  - Expire: verified, `expiresAt < today (Perth)` → status `pending`, audit `{adminId: "system", action: "expire"}`, email. Use a status guard in the UPDATE.
  - Re-approval clears `warnedAt`
- The admin member page shows "system" for `adminId = "system"`.
- **Tests**: warn once; expire only verified members; Perth date boundary; approve without expiry is rejected.

### A5. Error monitoring
- `@sentry/nextjs` with `instrumentation.ts`, client and server config, source maps uploaded on Vercel build. Strip PII: no request bodies, user id only.
- Swallowed errors still need reporting. `sendStatusEmail` and other email sends `console.error` and continue, so add `Sentry.captureException` there (or Sentry's console integration for `error` level).
- Alerts: email the admin on a new issue, plus a spike alert.

### A6. Invite funnel metrics
In `lib/metrics.ts pilotMetricsBetween`, add invited → registered → verified → first request or offer → first completed exchange. Show it as a row on `/admin/metrics`.

### A7. Production readiness checklist (operations, no code)
- [ ] M3 merged, migrations applied to the production Neon branch, point-in-time restore enabled
- [ ] Production env vars set: Resend, Pusher, Blob, Sentry, `CRON_SECRET`, better-auth secret and URL
- [ ] Resend sending domain verified (SPF, DKIM, DMARC); test every email template from `docs/email-templates.md`
- [ ] Domain decided: how does `traderight.io` link to the app? (PRD open question.) Its launch enquiries go to the waitlist.
- [ ] Playwright e2e passes against the production preview; manual phone run-through on iOS Safari and Android Chrome
- [ ] Admin account(s) made with the make-admin script; the admin knows how to check a licence on the WA register
- [ ] Terms and privacy reviewed and published

---

## Part B — Pilot run (6 weeks)

`docs/pilot-runbook.md` (written in A) covers:

**Seeding**
- One launch cluster: pick the suburbs where the founder's contacts are concentrated
- Target 30–50 invited electricians in week 1, then waitlist batches weekly
- A personal message with each invite link

**Admin daily routine (~20 min)**
- Verification queue under 48 h
- Open reports
- New feedback
- New Sentry issues
- Requests with no offer after 24 h: nudge known members by hand (the cold-start mitigation)

**Defect triage**

| Severity | Meaning | Fix |
|---|---|---|
| S1 | Data loss or exposure, can't register/verify/accept/message | Same day |
| S2 | Broken flow with a workaround | Weekly release |
| S3 | Cosmetic or polish | Backlog |

- Log every issue in one list: GitHub issues labelled `pilot`
- Release notes go to members by email

**Weekly**: metrics snapshot (copy `/admin/metrics` into the runbook log), feedback themes, one change shipped from feedback.

**Week 3 check-in**: if fewer than ~10 requests have had an offer, widen invites before week 6.

## Part C — Go/no-go review (end of week 6)
Fill in the PRD's TBD targets from pilot baselines. Proposed thresholds for discussion:

| Metric | Go if |
|---|---|
| Requests receiving ≥1 offer | ≥ 50% |
| Median time to first offer | ≤ 4 h |
| Accepted offers confirmed complete | ≥ 60% |
| Registration → verification | ≤ 48 h median (PRD) |
| Members with ≥2 exchanges | ≥ 25% of active members |
| Open S1/S2 defects | 0 |

The outcome is one of three: widen Perth (open registration), extend the pilot, or rework. Record it in the PRD, set the milestone to complete, and fill in the success-metric targets.

---

## Risks
| Risk | Mitigation |
|---|---|
| Cold start: requests get no offers | One cluster, personal seeding, daily manual nudges, week-3 check |
| Legal entity not settled, so terms can't be published | Start the terms draft now; this blocks launch, not the build |
| A member's licence expires mid-exchange and they lose access to the confirm/review screens | Expiry status is `pending`, which blocks `/exchange`. Accept for the pilot and resolve by hand. Later, allow pending members to finish open exchanges |
| Existing verified members have no expiry | Backfill before launch; the cron skips null expiry (shown as a count on the admin queue) |
| Invite email hits spam | Verified Resend domain; the admin also sends the link personally |
| Sentry captures personal data | `sendDefaultPii: false`, scrub request bodies |

## Out of scope for M4
- Open registration (that's the go decision)
- Automated licence register lookup
- A survey after the first exchange (picked feedback form only)
- Native apps
- Other cities or trades
- Payments

## Task order
1. Migration: invite, waitlist, feedback, user columns (A1–A4 schema)
2. A1 invites/waitlist + hook + tests
3. A4 licence expiry (approve form, cron, backfill banner) + tests
4. A2 feedback
5. A5 Sentry
6. A3 terms pages + checkbox (content placeholder until legal review)
7. A6 funnel metrics
8. Runbook + A7 checklist → launch
9. Pilot weeks 1–6 → review

A1/A4, A2 and A5 are independent after the migration and can run in parallel, as in M2 and M3.
