# Plan: TradeExchange M1 — Foundation (accounts + licence verification)

**Source PRD**: `.claude/prds/tradeexchange-phase-one.prd.md`
**Selected Milestone**: 1 — Foundation
**Complexity**: Medium

## Summary
Stand up a new mobile-first web app where a Perth electrician registers once as a TradeRight member, uploads a photo of their electrical licence, and waits in `pending` until an admin approves, declines or suspends them from a dashboard. Licence images are purged when the admin verifies. Only `verified` members can reach the (future) TradeExchange area; everything else is gated.

## Context & decisions carried in
- **Greenfield**: no code exists under `/Users/toshioj/Projects/Traderight/` — only docs. No patterns to mirror; this plan sets them.
- **Auth**: better-auth (user decision).
- **Hosting**: Vercel (CLI setup in progress).
- **Verification**: licence photo only, manual admin check, ≤48h target, image purged on approval (user decision).
- **Source of truth**: the PRD (buyer-driven requests). `Traderight-user-stories.md` still describes the superseded seller-listing model (Listings, Reserve modal, Discover feed of stock) and UK licence bodies (NICEIC/NAPIT). For M1 only its onboarding/admin screens are reused: UID-000A (verification gate), UID-000B (sign-in), UID-102 (verification queue), UID-103 (user detail + audit log). UID-000C (Pro $9/mo upsell) and the "Skip — just browsing" guest path are out of scope. `TradeRight-API-ui.md` is empty.

## Proposed stack (confirm before Task 1)
| Concern | Choice | Why |
|---|---|---|
| App | Next.js (App Router) + TypeScript | First-class on Vercel; better-auth has a Next.js integration; one codebase for member + admin UI |
| Database | Postgres (Neon via Vercel Marketplace) + Drizzle ORM | better-auth has a Drizzle adapter; relational fits members/businesses/requests/offers later |
| Auth | better-auth: email + password, email verification, `admin` plugin | Admin plugin gives roles, ban/unban, list users — covers suspend and admin access |
| Licence images | Private object storage (Vercel Blob private store, or S3 if private Blob is unavailable) | Images must never be publicly reachable; served to admins only via short-lived access |
| Email | Resend (verification + status emails) | Simple API; needed for email verification and approval/decline notices |
| UI | Tailwind CSS | Fast mobile-first layout |
| Tests | Vitest (unit/integration), Playwright (E2E) | Standard for Next.js |

## Data model (M1)
- `user` (better-auth core) + additional fields: `phone`, `trade` (`electrical`), `licenceNumber`, `licenceState` (`WA`), `homeRegion`, `verificationStatus` (`pending` | `verified` | `declined` | `suspended`), `verifiedAt`, `verifiedBy`, `declineReason`.
- `session`, `account`, `verification` (better-auth core).
- `licence_submission`: `id`, `userId`, `storageKey` (nullable after purge), `submittedAt`, `reviewedAt`, `outcome`, `purgedAt`.
- `admin_audit_log`: `id`, `adminId`, `targetUserId`, `action`, `reason`, `createdAt` — append-only.
- Role: better-auth `role` (`member` | `admin`). Keep `verificationStatus` separate from `role` so future trades/modules can gate on it.

## Files to Change
| File | Action | Why |
|---|---|---|
| `traderight-app/` (new repo) | CREATE | Next.js project root |
| `lib/auth.ts` | CREATE | better-auth server config (Drizzle adapter, email/password, admin plugin, additional fields) |
| `lib/auth-client.ts` | CREATE | better-auth client |
| `app/api/auth/[...all]/route.ts` | CREATE | better-auth route handler |
| `db/schema.ts` | CREATE | Drizzle schema incl. better-auth tables, `licence_submission`, `admin_audit_log` |
| `db/migrations/*` | CREATE | Generated migrations |
| `lib/storage.ts` | CREATE | Private upload, signed admin read, delete (purge) |
| `lib/verification.ts` | CREATE | Status transitions: submit, approve (+purge), decline, suspend, restore — each writes audit log |
| `middleware.ts` | CREATE | Route gating: unauthenticated → sign-in; `pending/declined/suspended` → status page; `/admin` → admin role only |
| `app/(auth)/sign-up/page.tsx` | CREATE | Registration form (UID-000A adapted) |
| `app/(auth)/sign-in/page.tsx` | CREATE | Sign-in (UID-000B) |
| `app/(member)/verify/page.tsx` | CREATE | Licence photo upload + current status |
| `app/(member)/exchange/page.tsx` | CREATE | Placeholder home for verified members (M2 fills it) |
| `app/admin/verification/page.tsx` | CREATE | Queue with time-waiting / 48h SLA flag (UID-102) |
| `app/admin/users/[id]/page.tsx` | CREATE | User detail, licence image view, approve/decline/suspend/restore, audit log (UID-103) |
| `scripts/create-admin.ts` | CREATE | Bootstrap the first admin account |
| `tests/**` | CREATE | Unit, integration and E2E tests below |

## Tasks
### Task 1: Scaffold and deploy an empty app
- **Action**: Create Next.js + TS + Tailwind app; link to Vercel; provision Neon Postgres and private blob storage; set env vars.
- **Validate**: `npm run build` passes; preview URL loads.

### Task 2: Database schema + better-auth
- **Action**: Drizzle schema with better-auth tables and additional user fields; enable email/password with required email verification, admin plugin; generate and run migrations.
- **Validate**: integration test — sign up creates a user with `verificationStatus = pending`, `role = member`.

### Task 3: Registration form
- **Action**: Collect name, email, password, phone, licence number, licence state (WA only in pilot), home region. Validate server-side (licence number format, required fields, duplicate licence number rejected).
- **Validate**: unit tests on validation; duplicate licence → clear error.

### Task 4: Licence photo upload
- **Action**: Authenticated pending member uploads one image (JPEG/PNG/HEIC, size cap, re-upload replaces previous and deletes old object). Stored privately; `licence_submission` row created.
- **Validate**: integration test — object not publicly fetchable; re-upload leaves one object.

### Task 5: Access gating
- **Action**: Middleware + server-side checks: only `verified` members reach `/exchange`; `pending` sees status/upload page; `declined` sees reason and can resubmit; `suspended` sees a notice; `/admin/*` requires `role = admin`.
- **Validate**: E2E — each status lands on the right page; a member hitting `/admin` is refused.

### Task 6: Admin verification queue + user detail
- **Action**: Queue of pending submissions sorted oldest first with hours waiting and a flag past 48h. Detail view shows applicant fields and the licence image via a short-lived signed URL. Actions: Approve, Decline (reason required), Suspend (reason required), Restore.
- **Validate**: E2E — admin approves a pending member who can then reach `/exchange`.

### Task 7: Purge + audit
- **Action**: Approve deletes the licence object and sets `storageKey = null`, `purgedAt`; keeps licence number, state, verifiedAt, verifiedBy. Every admin action writes `admin_audit_log`.
- **Validate**: integration test — after approve, object is gone and audit row exists; audit log has no update/delete path.

### Task 8: Status emails
- **Action**: Email on email-verification, approval and decline (with reason).
- **Validate**: integration test with a mocked mail transport.

### Task 9: Metrics hooks
- **Action**: Record timestamps needed for PRD metrics (registered, submitted, reviewed) and show counts + median time-to-verify on the admin queue page.
- **Validate**: unit test on the median calculation.

## Validation
```bash
npm run lint
npm run typecheck
npm run test          # vitest
npm run test:e2e      # playwright, mobile viewport
npm run build
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Private storage choice (Vercel Blob private access availability) | Medium | Confirm in Task 1; fall back to S3 with signed URLs |
| Licence images leak via public URL or logs | Low | Private bucket, signed short-lived reads, admin-only route, never log URLs |
| better-auth additional fields vs. admin plugin conflicts | Low | Spike in Task 2 before building UI |
| Fake or borrowed licence photo | Medium | Admin checks WA licence register (process TBD in PRD open questions) |
| Retention of declined applicants' images unspecified | Medium | Default: purge on decline too, unless told otherwise |
| Stack not yet confirmed | — | Get sign-off on the stack table before Task 1 |

## Acceptance
- [ ] A Perth electrician can register, verify email and upload a licence photo from a phone
- [ ] An admin can approve, decline (with reason), suspend and restore from the dashboard
- [ ] Only verified members reach `/exchange`; admin routes are admin-only
- [ ] Licence image is deleted on approval; audit log records every admin action
- [ ] Queue shows 48h SLA breaches and median time-to-verify
- [ ] All validation commands pass
