# Email templates (Resend)

All email copy lives in Resend as **published templates**; code only sends a template id plus variables
(`sendTemplate` in `lib/email.ts`). Create each template below in the Resend dashboard with exactly this id
and these variable names (Resend variables are case-sensitive), then publish it.

**Before any mail sends:** the domain in `EMAIL_FROM` must be verified in Resend (add the SPF and DKIM DNS
records Resend shows for the domain). Until then every send fails with a 400. Failures are logged, never shown
to users, and never block sign-up, password reset or an admin decision.

| Template id | Sent when | Subject suggestion | Variables |
|---|---|---|---|
| `verify-email` | Sign-up | Confirm your TradeRight email | `NAME`, `VERIFY_URL` |
| `welcome` | Sign-up, once per member (`lib/email.ts` `sendWelcomeEmail`, idempotency key `welcome/{userId}`; never blocks sign-up; skipped for `@traderight.test`). **Template not created yet: publish it in Resend.** | G'day {NAME}, here's how TradeRight works | `NAME` (first name), `EXCHANGE_URL` (/exchange), `LICENCE_URL` (/licence). Body: the 5 Get started steps (licence, suburb, photo, notifications, post or offer) and a button to `EXCHANGE_URL` |
| `reset-password` | Member requests a reset at `/forgot-password` | Reset your TradeRight password | `NAME`, `RESET_URL` |
| `licence-approved` | Admin approves the licence | You're verified on TradeRight | `NAME`, `APP_URL` (/exchange) |
| `licence-declined` | Admin declines the licence | We couldn't verify your TradeRight licence | `NAME`, `REASON`, `LICENCE_URL` (/licence) |
| `account-suspended` | Admin suspends the account | Your TradeRight account has been suspended | `NAME`, `REASON` (optional) |
| `account-restored` | Admin restores the account | Your TradeRight account has been restored | `NAME`, `APP_URL` (/sign-in) |
| `offer-received` | A member makes an offer on your request | New offer on your TradeRight request | `NAME`, `PRICE`, `REQUEST`, `REQUEST_URL` |
| `offer-accepted` | The buyer accepts your offer | Your offer was accepted on TradeRight | `NAME`, `REQUEST`, `BUYER`, `THREAD_URL` |
| `offer-closed` | The buyer accepts another offer on a request you offered on | A request you offered on is closed | `NAME`, `REQUEST`, `REQUEST_URL` |
| `exchange-confirm-requested` | The other member marks the exchange complete | Please confirm your exchange on TradeRight | `NAME`, `REQUEST`, `OTHER`, `THREAD_URL` |
| `exchange-completed` | Both members confirm the exchange (invites a review within 14 days) | Your exchange is complete on TradeRight | `NAME`, `REQUEST`, `OTHER`, `THREAD_URL` |
| `exchange-cancelled` | The other member marks that the exchange didn't go ahead | An exchange didn't go ahead on TradeRight | `NAME`, `REQUEST`, `OTHER`, `THREAD_URL` |
| `offer-reopened` | The buyer reopens a request you offered on; your offer is open again | Your offer is open again on TradeRight | `NAME`, `REQUEST`, `REQUEST_URL` |
| `new-message` | The other member sends a chat message (at most 1 per thread per recipient per 30 min) | {OTHER} sent you a message on TradeRight | `NAME`, `OTHER`, `REQUEST`, `MESSAGE` (max 140 chars), `THREAD_URL` |
| `pilot-invite` | Unused: the waitlist was removed when sign-up opened. The Resend template stays. | You're invited to the TradeRight pilot | `NAME`, `INVITE_URL`, `DAYS` (days until the invite expires) |
| `licence-expiring` | Daily job: a verified member's licence expires within 30 days (sent once per expiry date) | Your licence expires soon | `NAME`, `EXPIRES` (YYYY-MM-DD), `LICENCE_URL` |
| `licence-expired` | Daily job: the licence has expired; the account is back to unverified until a renewed licence is approved | Your licence has expired | `NAME`, `EXPIRES` (YYYY-MM-DD), `LICENCE_URL` |

M4 templates, created and published via the Resend CLI (ids: pilot-invite `4f0a6fb5-49a0-4014-8ca5-3f4f87903f3b`,
licence-expiring `441f563b-4d25-44a3-83e9-9d16b69db911`, licence-expired `cda7dd7a-d598-412c-a4b2-1567acd216b7`).
Fallbacks: `NAME` "there", `DAYS` "14", `EXPIRES` "soon" (expiring) / "its expiry date" (expired). licence-expiring asks
the member to send their new expiry date through Send feedback, since the sender is no-reply.

Notes:
- `REASON` is only sent when the admin gave one. In `account-suspended`, give `REASON` a fallback value in
  Resend (e.g. "Contact support for details") so the template renders without it.
- `RESET_URL` and `VERIFY_URL` are single-use links that expire; the copy should say so and say to ignore the
  email if the member didn't ask for it.
- Deep links (E1) are passed as absolute `*_URL` variables built from `BETTER_AUTH_URL` (the same origin better-auth
  uses for `VERIFY_URL`/`RESET_URL`): `REQUEST_URL` = `/exchange/requests/<id>`, `THREAD_URL` = `/exchange/threads/<offerId>`,
  `LICENCE_URL` = `/licence`, `APP_URL` = `/exchange` (approved) or `/sign-in` (restored). `*_URL` values are never
  HTML-escaped. Templates published before E1 ignore them until the copy below is published.

## Status emails from code

```ts
sendStatusEmail(user: { id; email; name }, status: "approved" | "declined" | "suspended" | "restored", reason?: string, at?: Date)
```

- Never throws; logs failures. Call it **after** the decision is committed (awaited, or inside `after()`).
- Idempotency key is `status/<userId>/<status>/<at>`. Pass the stored decision timestamp as `at` so a retried
  call for the same decision sends once; a later decision (e.g. a second decline) has a new `at` and sends.
  Resend keeps idempotency keys for 24 hours.

## Exchange emails from code

```ts
sendExchangeEmail(kind: "offer-received" | "offer-accepted" | "offer-closed", to: { id; email; name }, vars, key)
```

- Call sites use `notify(to, kind, { title, href, emailVars, emailKey })` (`lib/notifications.ts`), which writes the
  in-app notification, pushes it on `private-user-<id>`, and calls `sendExchangeEmail` with the href as `*_URL`.
- Template alias = `kind`; `NAME` comes from `to.name`. Created and published via the Resend CLI
  (ids: offer-received `ce27b696-2865-479c-94fe-c26247f77eaf`, offer-accepted `d5509b6a-8fba-4c23-874a-85f5a89f050d`,
  offer-closed `18e3a834-bd34-40f9-aa38-c4ff0cfa2c27`), same style as `licence-approved`; a button links to the `*_URL` (since 2026-12-29).
- `PRICE` is passed already formatted with the dollar sign (e.g. `$45.50`); the template adds no `$`.
- `REQUEST` is the request description; `sendExchangeEmail` truncates it to 80 characters. `BUYER` is the buyer's
  first name.
- Keys: `offer-received/<offerId>`, `offer-accepted/<offerId>`, `offer-closed/<offerId>` (one email per
  recipient, since each closed offer has its own id). Never throws; an email failure can't undo an accept.
- Fallbacks set in Resend: `NAME` "there", `PRICE` "a price", `REQUEST` "your request" / "their request" /
  "a request", `BUYER` "The buyer".
- M3 kinds, created and published the same way (ids: exchange-confirm-requested
  `f7b3af07-c812-40a5-8a2d-41bad4c08a9a`, exchange-completed `841ceef9-0038-41a8-b360-74d1653323cc`,
  exchange-cancelled `99001137-91ab-4cb8-8dc8-786efcab2b9a`, offer-reopened `ae03b7d7-e71a-4c8f-9dbe-b34b082f19db`):
  `exchange-confirm-requested`, `exchange-completed`, `exchange-cancelled` take {`REQUEST`, `OTHER`};
  `offer-reopened` takes {`REQUEST`}. `OTHER` is the other member's first name. Each has a button to its `*_URL`
  (since 2026-12-29), like the others.
- M3 fallbacks: `NAME` "there"; `REQUEST` "your exchange" (the three exchange-* kinds) / "their request"
  (offer-reopened); `OTHER` "The other member" (confirm-requested, cancelled, where it starts a sentence) /
  "the other member" (completed).

## New-message email (E2)

`notifyNewMessage(offerId, senderId, body)` in `lib/notifications.ts`, run after the response (`after()`) by `sendMessage`.
It refreshes the recipient's single unread `new-message` bell notification for the thread, then emails only if no
`new-message` email went to that recipient for that thread in the last 30 minutes (claimed atomically via
`offer.buyer_message_email_at` / `seller_message_email_at`). Key: `new-message/<offerId>/<recipientId>/<ms>`.
Fallbacks to set in Resend: `NAME` "there", `OTHER` "A member", `REQUEST` "your exchange".

## Template copy to publish

**Published 2026-12-29 via the Resend CLI (partly).** `new-message` was created and published with the copy in its row
below (id `aa6cbc78-3f8b-423b-a43a-7e2556ceb771`). Every other live template (all but `pilot-invite`) kept its existing
copy, subject and fallbacks and gained one primary button (navy `#16244a`, white text, 6px radius, 44px, table-based) linking to
its `*_URL`; "Sign in to TradeRight" lines the button replaces were reworded, and the plain-text version ends with
"<label>: <url>". `verify-email`/`reset-password` kept their links; only the button style changed. The new subjects,
preheaders and body lines in the rows below other than `new-message` are **not** published yet.

`*_URL` fallbacks (the deployed code before E1/E2 sends no `*_URL`), origin `https://traderight-dev.vercel.app` (the app's host until it moves to `traderight.io`; see "When the app moves to traderight.io" in [ship-ux-facebook-p0.md](ship-ux-facebook-p0.md)):
`REQUEST_URL`/`THREAD_URL` `<origin>/exchange` (offer-*, exchange-*); `APP_URL` `<origin>/licence` (licence-approved,
account-restored, account-suspended; account-suspended's code sends no URL, so it always uses the fallback);
`LICENCE_URL` `<origin>/licence` (licence-*). `new-message`: `NAME` "there", `OTHER` "A member", `REQUEST` "your
exchange", `THREAD_URL` `<origin>/exchange/messages`, `MESSAGE` none (the CLI rejects an empty fallback; code always sends it).
Pre-change backups (full JSON per alias): `/private/tmp/claude-501/s/394048586296/scratchpad/resend-backup/` (temporary
folder: copy it somewhere durable if needed). Roll back with `resend templates update <alias> --subject … --html-file …
--text-file … --var …` from a backup, then `resend templates publish <alias>`; delete `new-message` with
`resend templates delete new-message --yes`.

Style: Facebook-notification short, one primary button.

| Template | Subject | Preheader | One-line body | Button → link |
|---|---|---|---|---|
| `new-message` | {{OTHER}} sent you a message | "{{MESSAGE}}" | {{OTHER}} replied about {{REQUEST}}: "{{MESSAGE}}" | Reply → `THREAD_URL` |
| `offer-received` | New offer: {{PRICE}} for your request | Someone near you can help. | You have a {{PRICE}} offer on {{REQUEST}}. | View offer → `REQUEST_URL` |
| `offer-accepted` | {{BUYER}} accepted your offer | Arrange pickup in the chat. | {{BUYER}} accepted your offer on {{REQUEST}}. Message them to arrange pickup. | Open chat → `THREAD_URL` |
| `offer-closed` | A request you offered on is closed | No action needed. | The buyer went with another offer on {{REQUEST}}. | Find more requests → `REQUEST_URL` |
| `offer-reopened` | Your offer is open again | The buyer reopened their request. | {{REQUEST}} is open again and your offer is back in the running. | View request → `REQUEST_URL` |
| `exchange-confirm-requested` | {{OTHER}} marked your exchange complete | One tap to confirm. | Confirm that your exchange for {{REQUEST}} happened. | Confirm → `THREAD_URL` |
| `exchange-completed` | Exchange complete. How did it go? | Leave a review within 14 days. | Your exchange with {{OTHER}} for {{REQUEST}} is done. | Leave a review → `THREAD_URL` |
| `exchange-cancelled` | {{OTHER}} said the exchange didn't go ahead | You can reopen your request. | {{OTHER}} marked the exchange for {{REQUEST}} as not going ahead. | View exchange → `THREAD_URL` |
| `licence-approved` | You're verified | Start trading with sparkies near you. | Your licence is approved. You can now post requests and make offers. | Open TradeRight → `APP_URL` |
| `licence-declined` | We couldn't verify your licence | Upload a new photo to try again. | {{REASON}} | Upload again → `LICENCE_URL` |
| `account-restored` | Your account is active again | Welcome back. | Your account has been restored. | Sign in → `APP_URL` |
| `licence-expiring` | Your licence expires {{EXPIRES}} | Keep your account verified. | Your licence expires on {{EXPIRES}}. Send us your renewed licence before then. | Update licence → `LICENCE_URL` |
| `licence-expired` | Your licence has expired | Renew to keep trading. | Your licence expired on {{EXPIRES}}, so your account is unverified until a renewed licence is approved. | Update licence → `LICENCE_URL` |

`account-suspended`, `verify-email`, `reset-password` and `pilot-invite` keep their current copy.
