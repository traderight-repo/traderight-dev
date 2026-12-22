# Perth pilot runbook (M4)

Six weeks from launch day, then the go/no-go review (plan: `docs/tradeexchange-m4-perth-pilot.plan.md`).

> Written for the Perth pilot; sign-up is now open Australia-wide. Open work lives in `docs/backlog.md`.

## Before launch (all must be ticked)
- [ ] Test launch passed on the Vercel URL: `docs/test-launch-checklist.md`
- [ ] Migration 0005 applied to production (`npm run db:migrate`), Neon point-in-time restore on
- [ ] Vercel env: `CRON_SECRET` (random, 32+ chars), `NEXT_PUBLIC_SENTRY_DSN`; existing Resend, Pusher, Blob and better-auth vars
- [ ] Resend: sending domain verified (SPF, DKIM, DMARC); templates `licence-expiring`, `licence-expired` published (see `email-templates.md`); send each template to yourself once
- [ ] Sentry project made; alert rules: email on every new issue, and on a spike
- [ ] Every verified member has a licence expiry (the queue page shows the count without one)
- [ ] `/terms` and `/privacy` replaced with reviewed text, `TERMS_VERSION` in `lib/terms.ts` changed from `…-draft`
- [ ] Playwright suite green against the production preview; manual run-through on an iPhone (Safari) and an Android phone (Chrome)
- [ ] `traderight.io` "Join" links point to `/register`
- [ ] Launch cluster picked (suburbs where we know the most electricians)

## Seeding (week 1)
- Make one code per person at `/admin/invites` with their name as the note, and send the link personally (text or WhatsApp).
- Aim for 30–50 electricians in the launch cluster in week 1. Sign-up is open, so anyone can also join from `/register` without a code.

## Daily (about 20 minutes)
1. **Queue**: verify every licence within 48 hours. Check it against the licence register for the member's state and enter the expiry date from the photo.
2. **Reports**: hide or dismiss; suspend from the member's page if needed.
3. **Feedback**: read it all; mark done with a note when it's handled or logged.
4. **Sentry**: new issues → triage below.
5. **Cold start**: requests with no offer after 24 hours → message members you know who might have it.

## Defect triage
| Severity | Meaning | Fix |
|---|---|---|
| S1 | Data loss or exposure; can't register, verify, accept or message | Same day |
| S2 | A flow is broken but has a workaround | Weekly release (Tuesday) |
| S3 | Cosmetic or polish | Backlog |

Log every defect and feedback theme as a GitHub issue labelled `pilot`. Email members a short note with each weekly release.

## Weekly
- Copy the `/admin/metrics` numbers (last 7 days, plus the invite funnel) into the log below.
- Ship at least one change that came from feedback.
- **Week 3 check**: if fewer than ~10 requests have received an offer, widen invites before week 6.

## Go/no-go (end of week 6)
Proposed thresholds (to confirm): ≥50% of requests get an offer; median time to first offer ≤4h; ≥60% of accepted offers
confirmed complete; median registration → verification ≤48h; ≥25% of active members with 2+ exchanges; no open S1/S2.
Outcome: continue the open beta, extend it, or rework. Record it in the PRD and set targets there.

## Weekly log
| Week | Requests | % with offer | Median to 1st offer | Completed % | Invited → verified → active | Notes |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
