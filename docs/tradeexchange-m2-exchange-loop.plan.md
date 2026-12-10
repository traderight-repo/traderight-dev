# Plan: TradeExchange M2 — Core exchange loop (requests, offers, accept, realtime chat)

## Summary
Replace the `/exchange` placeholder with the buyer-driven loop: a verified member posts a request (parts, tools, equipment or hire), every verified member in Perth sees it (own region first), others respond with priced offers, the buyer accepts one (all others close automatically), and the two members chat privately in realtime to agree the exact pickup point. Members are emailed when an offer arrives, is accepted, or is closed.

## User Story
As a verified Perth electrician, I want to post what I need and get offers from other verified sparkies nearby, then pick one and arrange pickup privately, so that I can source parts fast and others can turn surplus stock into cash.

## Problem → Solution
`/exchange` shows "Posting requests and offers is coming soon." → a working request → offer → accept → private realtime chat loop, gated to verified members.

## Metadata
- **Complexity**: Large (new tables, 5 pages, a realtime service, 3 email templates)
- **Source PRD**: `.claude/prds/tradeexchange-phase-one.prd.md`
- **PRD Phase**: Milestone 2 — Core exchange loop (PRD scope items 3–7)
- **Estimated Files**: ~22

## Decisions (user, 2026-12-10)
| Question | Decision |
|---|---|
| Feed scope | ~~All Perth, own region first~~ **Superseded 2026-12-10:** radius (km) around the member's home suburb, with a Map tab — see `tradeexchange-ui-screen-flow.plan.md` (suburb centroids, haversine query, Leaflet). UI follows that plan's design system and screen flow |
| Messaging | Realtime chat |
| Notifications | Email in M2: offer received, offer accepted, offer closed |
| Request photos | Public blob URL |

**Realtime provider: Pusher Channels, cluster `ap4` (Sydney).** Neon Realtime (beta) only runs in `aws-us-east-1/2`, `eu-central-1`, `ap-southeast-1`; the TradeRight DB is in `ap-southeast-2` (Sydney), so using it means moving the database. Postgres stays the source of truth for every message; Pusher only pushes "new message" events to the two participants. Free Sandbox (200k msgs/day, 100 concurrent connections) covers the pilot. **Needs the user to create a Pusher account + Channels app (cluster ap4) before Task 7.**

---

## UX Design

### Before
```
/exchange: "Welcome, Sam. Your licence is verified."
           "Posting requests and offers is coming soon."
```

### After
```
/exchange                         /exchange/requests/new
┌──────────────────────────┐      ┌──────────────────────────┐
│ TradeExchange [+ Request]│      │ What do you need?        │
│ Region [All ▾] Cat [All▾]│      │ Category  ○parts ○tools  │
│ ── Perth North (yours) ──│ ───▶ │           ○equip ○hire   │
│ 20A RCBO, Clipsal 2 offers      │ Part no. (optional)      │
│ ── Other regions ──      │      │ Description              │
│ Cable drum hire  0 offers│      │ Photo (optional)         │
│ My requests · My offers  │      │ [Post request]           │
└──────────────────────────┘      └──────────────────────────┘
/exchange/requests/[id]
 buyer:  offers list → [Accept] → "Accepted. Message Dave" → /exchange/threads/[offerId]
 others: request details → offer form (price $, details, pickup suburb) or "Your offer: $45 · pending/accepted/closed"
/exchange/threads/[offerId]: realtime chat between buyer and accepted seller
```

### Interaction Changes
| Touchpoint | Before | After | Notes |
|---|---|---|---|
| `/exchange` | Placeholder | Feed of open requests + my requests/offers | Own region first |
| Post request | — | Form, optional photo (resized/re-encoded in browser) | Photo is a public URL |
| Make offer | — | Price (AUD), details, approx. pickup suburb | One offer per member per request |
| Accept | — | Buyer accepts one; others auto-close | Emails to all sellers |
| Chat | — | Private thread per accepted offer | Exact pickup point is shared here only |

---

## Mandatory Reading (all paths under `traderight-app/`)
| Priority | File | Why |
|---|---|---|
| P0 | `lib/verification.ts` | Service-function pattern: returns `string \| null` (error message), status checks first |
| P0 | `lib/admin.ts` | `db.batch([...])` for multi-statement writes; email after commit |
| P0 | `app/licence/actions.ts`, `app/licence/form.tsx` | Server action + `useActionState` form; `shrink()` resize/re-encode |
| P0 | `lib/access.ts` | `requireLanding("/exchange")` gate, `currentUser()` |
| P0 | `db/schema.ts` | Naming: `snake_case` columns, `text` ids with `crypto.randomUUID()` |
| P1 | `lib/email.ts` | `sendTemplate` + never-throw wrapper (`sendStatusEmail`) |
| P1 | `app/admin/users/[id]/licence/route.ts` | Route-handler auth check pattern (for the Pusher auth route) |
| P1 | `lib/verification.test.ts`, `lib/email.test.ts`, `e2e/gating.spec.ts` | Test patterns |
| P2 | `docs/email-templates.md` | Template names/variables registry |

## External Documentation
| Topic | Source | Key Takeaway |
|---|---|---|
| Pusher private channels | pusher.com/docs/channels/server_api/authorizing-users | Client subscribes to `private-…`; server route signs with `pusher.authorizeChannel(socketId, channel)` after its own access check |
| Pusher Node server | npm `pusher` | `new Pusher({ appId, key, secret, cluster: "ap4", useTLS: true }).trigger(channel, event, data)` |
| Pusher browser client | npm `pusher-js` | `new Pusher(key, { cluster, channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" } })` |
| Neon Realtime regions | Neon skill/docs | Not available in `ap-southeast-2` — why Pusher was chosen |

---

## Patterns to Mirror

### SERVICE_PATTERN (error string or null)
```ts
// SOURCE: lib/verification.ts:10-14
export async function submitLicence(userId: string, file: File): Promise<string | null> {
  const [member] = await db.select({ status: user.verificationStatus }).from(user).where(eq(user.id, userId));
  if (!member || !["pending", "declined"].includes(member.status)) return "Your account can't submit a licence right now.";
  if (!file.size) return "Choose a photo of your licence.";
```

### SERVER_ACTION
```ts
// SOURCE: app/licence/actions.ts
export async function uploadLicence(_prev: UploadState, formData: FormData): Promise<UploadState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "Your session has expired. Please sign in again." };
  ...
  refresh();
  return { done: true };
}
```

### MULTI-WRITE + NOTIFY AFTER COMMIT
```ts
// SOURCE: lib/admin.ts:52-58
await db.batch([ setStatus(...), db.update(licenceSubmission).set({ outcome, reviewedAt: now }).where(...), audit ]);
// after the decision is committed; sendStatusEmail never throws, `now` keys idempotency per decision
await sendStatusEmail(target, ..., reason, now);
```

### SCHEMA
```ts
// SOURCE: db/schema.ts (licenceSubmission)
export const licenceSubmission = pgTable("licence_submission", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  submittedAt: timestamp("submitted_at").defaultNow().notNull(),
  outcome: text("outcome"), // null = awaiting review | approved | declined
}, (t) => [index("licence_submission_userId_idx").on(t.userId)]);
```

### PAGE GATE
```ts
// SOURCE: app/exchange/page.tsx
export const instant = false; // per-request session check; no useful static shell
const user = await requireLanding("/exchange");
```

### ROUTE HANDLER AUTH
```ts
// SOURCE: app/admin/users/[id]/licence/route.ts
if ((await currentUser())?.role !== "admin") return new Response("Not found", { status: 404 });
```

### EMAIL (never throws, idempotent per event)
`lib/email.ts:38-52` `sendStatusEmail`: `try { await sendTemplate(to, alias, vars, key) } catch (e) { console.error(...) }`.

### TESTS
- Integration tests hit the Neon **test** branch (`TEST_DATABASE_URL`, enforced in `vitest.config.ts`); users created via `auth.api.signUpEmail` with `test+${run}-…@traderight.test`, deleted in `afterAll` (`lib/verification.test.ts`).
- `vitest.setup.ts` globally mocks `@/lib/email`; mock `@/lib/realtime` the same way.
- E2E: Playwright, serial, throttle sign-ins (~3 per 10s per IP) — `e2e/gating.spec.ts`.

---

## Files to Change (under `traderight-app/`)
| File | Action | Justification |
|---|---|---|
| `db/schema.ts` | UPDATE | `exchange_request`, `offer`, `message` tables |
| `db/migrations/0003_*.sql` | CREATE (generated) | `npm run db:generate` |
| `lib/exchange.ts` | CREATE | Service: createRequest, listFeed, getRequestForViewer, makeOffer, acceptOffer, sendMessage, canAccessThread, threadFor |
| `lib/exchange.test.ts` | CREATE | Integration tests |
| `lib/realtime.ts` | CREATE | Pusher server client: `notifyThread`, `authorize` |
| `lib/storage.ts` | UPDATE | `putRequestPhoto()` (public) |
| `lib/shrink-image.ts` | CREATE | Move `shrink()` out of `app/licence/form.tsx` to share it |
| `app/licence/form.tsx` | UPDATE | Import `shrink` from `lib/shrink-image.ts` |
| `lib/email.ts`, `lib/email.test.ts` | UPDATE | `sendExchangeEmail` never-throw wrapper + tests |
| `app/exchange/page.tsx` | UPDATE | Feed + filters + my requests / my offers |
| `app/exchange/requests/new/{page,form,actions}` | CREATE | Post a request |
| `app/exchange/requests/[id]/{page,offer-form,offers,actions}` | CREATE | Detail, offer form, buyer's offers + accept |
| `app/exchange/threads/[id]/{page,chat,actions}` | CREATE | Realtime chat |
| `app/api/pusher/auth/route.ts` | CREATE | Private-channel authorization |
| `vitest.setup.ts` | UPDATE | Mock `@/lib/realtime` |
| `e2e/exchange.spec.ts` | CREATE | Full loop with buyer + two sellers |
| `docs/email-templates.md` | UPDATE | 3 new templates |
| Resend (CLI) | CREATE | Templates `offer-received`, `offer-accepted`, `offer-closed` |
| Vercel env (prod + preview) | UPDATE | `PUSHER_APP_ID`, `PUSHER_SECRET`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER=ap4` |

## NOT Building (M2)
- Completion confirmation, cancel/"did not proceed", reopen, reviews, profiles, moderation, metrics view → **M3**.
- Request expiry, editing requests/offers, withdrawing an offer, buyer cancelling an open request (M3 with cancel/reopen).
- Counter-offers, multiple accepted offers, quantities/stock tracking.
- Payments or any money handling (members settle directly).
- In-app/push notifications, unread badges, typing indicators, read receipts, chat attachments.
- Text/part-number search (filters are region + category only).
- Pagination beyond the newest 50 open requests (shortcut in Task 3).

---

## Step-by-Step Tasks

### Task 1: Schema + migration
- **ACTION**: Add three tables to `db/schema.ts`; generate and apply the migration.
- **IMPLEMENT**:
  - `exchange_request`: `id`, `buyerId` → user (cascade), `category` (`parts|tools|equipment|hire`), `partNumber` null, `description` not null, `photoUrl` null, `region` not null (buyer's `homeRegion` at post time), `status` not null default `open` (`open|accepted`), `createdAt`, `acceptedAt` null. Index `(status, created_at)`.
  - `offer`: `id`, `requestId` → exchange_request (cascade), `sellerId` → user (cascade), `priceCents` integer not null, `details` not null, `pickupSuburb` not null, `status` not null default `pending` (`pending|accepted|closed`), `createdAt`, `decidedAt` null. **Partial unique index** `offer_one_accepted` on `(request_id) WHERE status = 'accepted'`; unique `(request_id, seller_id)`.
  - `message`: `id`, `offerId` → offer (cascade), `senderId` → user (cascade), `body` not null, `createdAt`. Index `(offer_id, created_at)`.
- **MIRROR**: SCHEMA.
- **GOTCHA**: `npm run db:migrate` uses `DATABASE_URL_UNPOOLED` = **production**. Migrate the test branch first: `DATABASE_URL_UNPOOLED=$TEST_DATABASE_URL npm run db:migrate`, run tests, then production. Money is integer cents, never float.
- **VALIDATE**: migration SQL contains the partial unique index; `npm test` still green.

### Task 2: Share the image shrinker; public request-photo storage
- **ACTION**: Move `shrink()` + `MAX_EDGE` from `app/licence/form.tsx` to `lib/shrink-image.ts` (client-only). Add `putRequestPhoto(requestId, bytes)` to `lib/storage.ts` with `access: "public"`, path `requests/${requestId}/${uuid}.jpg`.
- **GOTCHA**: Request photos are **public**, so they must never keep EXIF (GPS of a van or home). The canvas re-encode strips EXIF; if `shrink()` falls back to the original file (e.g. HEIC on a browser that can't decode it), the request form refuses the photo ("Try a JPEG or PNG photo") instead of uploading the original. Server side, accept only JPEG (`imageType()`) for request photos.
- **VALIDATE**: licence tests still pass; a test that a non-JPEG request photo is rejected.

### Task 3: Exchange service `lib/exchange.ts`
- **ACTION**: All business rules live here; pages/actions stay thin.
- **IMPLEMENT** (writes return `string | null` error):
  - `requireVerified(userId)`: re-reads `verificationStatus` from the DB (sessions go stale after a suspend). Every write calls it.
  - `createRequest(userId, { category, partNumber?, description, photo? })`: category in list; description 5–1000 chars; partNumber ≤ 60; region = buyer's `homeRegion`.
  - `makeOffer(sellerId, requestId, { price, details, pickupSuburb })`: request `open`; seller ≠ buyer; price dollars → cents (`"45"`, `"45.50"`; max 2 decimals; $1–$1,000,000); details 2–500; suburb 2–60. Unique violation → "You've already made an offer on this request."
  - `acceptOffer(buyerId, offerId)`: caller is the request's buyer; request `open`, offer `pending`. One `db.batch`: offer → `accepted`, other pending offers → `closed`, request → `accepted`. The partial unique index is the race guard; a second concurrent accept fails → "This request already has an accepted offer." After commit: email accepted seller and each closed seller.
  - `canAccessThread(userId, offerId)`: offer `accepted`, user is its seller or the request's buyer, and user is verified.
  - `sendMessage(userId, offerId, body)`: `canAccessThread`; body 1–2000 chars; insert; then `notifyThread` (failure logged, not thrown).
  - Reads: `listFeed(viewer, { region?, category? })` — open requests not posted by the viewer, ordered `region = viewer.homeRegion DESC, created_at DESC`, limit 50, with offer counts; `myRequests`, `myOffers`, `getRequestForViewer` (buyer sees all offers; others only their own), `threadFor`.
- **MIRROR**: SERVICE_PATTERN, MULTI-WRITE + NOTIFY AFTER COMMIT.
- **GOTCHA**: No read ever returns another member's phone or email; show first name + region only. `// shortcut: newest 50 open requests, add pagination when the pilot has more`.
- **VALIDATE**: Task 10 tests.

### Task 4: Feed `/exchange`
- **ACTION**: Replace the placeholder: region/category filters (`searchParams`), feed grouped "Your region" / "Other regions", "Post a request" button, "My requests" / "My offers" with statuses.
- **MIRROR**: PAGE GATE — `requireLanding("/exchange")` also works on subpaths, since a verified member's landing page is `/exchange`.
- **VALIDATE**: browser — own-region request listed first; filter narrows the list.

### Task 5: Post a request `/exchange/requests/new`
- **ACTION**: Form (category radios, part number, description, optional photo) + server action → `createRequest`; photo shrunk with `lib/shrink-image.ts`; redirect to the new request.
- **MIRROR**: SERVER_ACTION; `app/licence/form.tsx` (useActionState, `aria-describedby` errors, 4 MB body limit).
- **VALIDATE**: post with and without photo; short description shows a field error.

### Task 6: Request detail, offers, accept `/exchange/requests/[id]`
- **ACTION**: Buyer: offers (price, details, pickup suburb, seller first name + region) with Accept; after accept, "Message <name>" → thread. Others: offer form, or "Your offer: $X · status" and, if accepted, their thread link.
- **GOTCHA**: Disable Accept while pending; show the race error if another tab accepted first. 404 for unknown ids.
- **VALIDATE**: two browsers — buyer accepts, the other seller sees "closed".

### Task 7: Realtime chat `/exchange/threads/[id]` (needs Pusher account)
- **ACTION**:
  - `npm i pusher pusher-js`; env vars in `.env.local` and Vercel (production + preview).
  - `lib/realtime.ts`: server client; `notifyThread(offerId, msg)` triggers `new-message` on `private-thread-${offerId}`; `authorize(socketId, channel)`.
  - `app/api/pusher/auth/route.ts`: POST form body `socket_id`, `channel_name`; require session; parse `offerId` from `private-thread-<id>`; `canAccessThread` else 403; return `authorizeChannel`.
  - Page server-renders history (`threadFor`, 404 if no access); client `chat.tsx` subscribes, appends incoming messages (dedupe by id), unsubscribes on unmount; send via server action → `sendMessage`. Banner: "Share the exact pickup point here. Payment is between you and the other member."
- **GOTCHA**: The auth route is the only access control for live events — never trust the channel name. If Pusher is down or unconfigured, messages still save and appear on refresh.
- **VALIDATE**: two browsers see each other's messages without reload; a third verified member gets 403 from `/api/pusher/auth` and 404 on the page.

### Task 8: Exchange emails
- **ACTION**: Create + publish Resend templates (CLI, same style as existing), document in `docs/email-templates.md`, add `sendExchangeEmail` to `lib/email.ts`.
  - `offer-received` → buyer: `NAME`, `PRICE`, `REQUEST` (description truncated to 80). Key `offer-received/${offerId}`.
  - `offer-accepted` → seller: `NAME`, `REQUEST`, `BUYER` (first name). Key `offer-accepted/${offerId}`.
  - `offer-closed` → other sellers: `NAME`, `REQUEST`. Key `offer-closed/${offerId}`.
- **GOTCHA**: Never throws (an email failure must not undo an accept). Closed-offer emails via `Promise.all`. No app links until the live domain is settled.
- **VALIDATE**: `lib/email.test.ts` cases; test sends to `delivered@resend.dev` leave no `{{{`.

### Task 9: Realtime mocks
- **ACTION**: `vitest.setup.ts` mocks `@/lib/realtime`; unit test for channel-name parsing in the auth route.

### Task 10: Tests — `lib/exchange.test.ts` + `e2e/exchange.spec.ts`
- **ACTION**: Integration tests per the table below; E2E seeds buyer + two verified sellers (like `gating.spec.ts`): post → two offers → accept → other seller sees closed → chat message (realtime when Pusher test keys are set, otherwise after reload).

---

## Testing Strategy

| Test | Input | Expected | Edge? |
|---|---|---|---|
| Unverified can't post | pending member → createRequest | error | ✓ |
| Post request | verified, valid fields | row with buyer's region, `open` | |
| Bad category / short description | `"food"`, `"hi"` | field error | ✓ |
| Price parsing | `"45"`, `"45.50"`, `"0"`, `"abc"`, `"45.555"` | 4500, 4550, error, error, error | ✓ |
| Offer on own request | buyer → makeOffer | error | ✓ |
| Duplicate offer | same seller twice | "already made an offer" | ✓ |
| Accept | buyer accepts A of A, B | A accepted, B closed, request accepted; emails accepted×1, closed×1 | |
| Accept race | concurrent accepts of A and B | exactly one succeeds | ✓ concurrency |
| Non-buyer accept | seller → acceptOffer | error | ✓ permission |
| Offer on accepted request | new seller → makeOffer | error | ✓ |
| Thread access | buyer, accepted seller, closed seller, stranger, suspended buyer | T, T, F, F, F | ✓ permission |
| Feed order | viewer in Peel; Peel + Perth North requests | Peel first; own requests excluded | |
| Suspended mid-flow | suspend buyer → sendMessage | error | ✓ |

### Edge Cases Checklist
- [x] Empty input (description, message body)
- [x] Maximum size (description 1000, message 2000, photo 4 MB)
- [x] Invalid types (category, price, non-JPEG photo)
- [x] Concurrent access (double accept → partial unique index)
- [x] Network failure (Resend/Pusher failures logged, never undo writes)
- [x] Permission denied (unverified, non-buyer accept, thread strangers)

---

## Validation Commands
```bash
cd traderight-app
DATABASE_URL_UNPOOLED=$TEST_DATABASE_URL npm run db:migrate   # test branch first
npx tsc --noEmit        # EXPECT: zero type errors
npm run lint            # EXPECT: clean
npm test                # EXPECT: all pass (test DB)
npx playwright test     # EXPECT: gating + exchange specs pass
npm run build           # EXPECT: passes
```
Browser: dev server with `DATABASE_URL=$TEST_DATABASE_URL`, two isolated sessions, run the full loop.

## Acceptance Criteria
- [ ] A verified member can post a request (with/without photo) and see it under "My requests"
- [ ] Other verified members see it in the feed, own region first, and can make one offer each
- [ ] The buyer can accept exactly one offer; the others close automatically; sellers are emailed
- [ ] Buyer and accepted seller chat in realtime; nobody else can read or subscribe
- [ ] Unverified/suspended members can't reach or write to any exchange route
- [ ] Request photos are public JPEGs with no EXIF
- [ ] All validation commands pass

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Pusher account/keys not ready | Medium | Blocks Task 7 | Tasks 1–6 and 8 don't need it; messages save to Postgres regardless |
| Public photos leak location/personal info | Medium | High | Re-encode strips EXIF; JPEG-only server check; form copy warns against photographing addresses |
| Double accept under race | Low | High | Partial unique index enforces one accepted offer |
| Migration applied to production by mistake | Medium | High | Test branch first (Task 1) |
| Cold start: requests get no offers | High | High | Feed shows all Perth; offer-received email brings buyers back |
| Pusher Sandbox limit (100 connections) | Low in pilot | Medium | Upgrade plan as the pilot grows |

## Notes
- M1 remains `in-progress`: open items are requiring email verification (needs a "check your email" step), the `mail.traderight.io` DNS records, and the live Vercel URL. None block M2 work on the test branch.
- M3 (Trust and measurement) builds on these tables: completion/cancel/reopen add statuses to `offer` and `exchange_request`; reviews key off an accepted offer.
- Copy this plan to `traderight-app/docs/` alongside the M1 plan, as was done for M1.
