# Email templates (Resend)

All email copy lives in Resend as **published templates**; code only sends a template id plus variables
(`sendTemplate` in `lib/email.ts`). Create each template below in the Resend dashboard with exactly this id
and these variable names (Resend variables are case-sensitive), then publish it.

**Before any mail sends:** the domain in `EMAIL_FROM` must be verified in Resend (add the SPF and DKIM DNS
records Resend shows for the domain). Until then every send fails with a 400. Failures are logged, never shown
to users, and never block sign-up, password reset or an admin decision.

| Template id | Sent when | Subject suggestion | Variables |
|---|---|---|---|
| `verify-email` | Sign-up | Confirm your email for TradeExchange | `NAME`, `VERIFY_URL` |
| `reset-password` | Member requests a reset at `/forgot-password` | Reset your TradeExchange password | `NAME`, `RESET_URL` |
| `licence-approved` | Admin approves the licence | You're verified on TradeExchange | `NAME` |
| `licence-declined` | Admin declines the licence | We couldn't verify your licence | `NAME`, `REASON` |
| `account-suspended` | Admin suspends the account | Your TradeExchange account is suspended | `NAME`, `REASON` (optional) |
| `account-restored` | Admin restores the account | Your TradeExchange account is active again | `NAME` |
| `offer-received` | A member makes an offer on your request | New offer on your TradeRight request | `NAME`, `PRICE`, `REQUEST` |
| `offer-accepted` | The buyer accepts your offer | Your offer was accepted on TradeRight | `NAME`, `REQUEST`, `BUYER` |
| `offer-closed` | The buyer accepts another offer on a request you offered on | A request you offered on is closed | `NAME`, `REQUEST` |
| `exchange-confirm-requested` | The other member marks the exchange complete | Please confirm your exchange on TradeRight | `NAME`, `REQUEST`, `OTHER` |
| `exchange-completed` | Both members confirm the exchange (invites a review within 14 days) | Your exchange is complete on TradeRight | `NAME`, `REQUEST`, `OTHER` |
| `exchange-cancelled` | The other member marks that the exchange didn't go ahead | An exchange didn't go ahead on TradeRight | `NAME`, `REQUEST`, `OTHER` |
| `offer-reopened` | The buyer reopens a request you offered on; your offer is open again | Your offer is open again on TradeRight | `NAME`, `REQUEST` |
| `pilot-invite` | Unused: the waitlist was removed when sign-up opened. The Resend template stays. | You're invited to the TradeRight pilot | `NAME`, `INVITE_URL`, `DAYS` (days until the invite expires) |
| `licence-expiring` | Daily job: a verified member's licence expires within 30 days (sent once per expiry date) | Your licence expires soon | `NAME`, `EXPIRES` (YYYY-MM-DD) |
| `licence-expired` | Daily job: the licence has expired; the account is back to unverified until a renewed licence is approved | Your licence has expired | `NAME`, `EXPIRES` (YYYY-MM-DD) |

M4 templates, created and published via the Resend CLI (ids: pilot-invite `4f0a6fb5-49a0-4014-8ca5-3f4f87903f3b`,
licence-expiring `441f563b-4d25-44a3-83e9-9d16b69db911`, licence-expired `cda7dd7a-d598-412c-a4b2-1567acd216b7`).
Fallbacks: `NAME` "there", `DAYS` "14", `EXPIRES` "soon" (expiring) / "its expiry date" (expired). licence-expiring asks
the member to send their new expiry date through Send feedback, since the sender is no-reply.

Notes:
- `REASON` is only sent when the admin gave one. In `account-suspended`, give `REASON` a fallback value in
  Resend (e.g. "Contact support for details") so the template renders without it.
- `RESET_URL` and `VERIFY_URL` are single-use links that expire; the copy should say so and say to ignore the
  email if the member didn't ask for it.
- Links to the app (sign-in, `/exchange`, `/licence`) are written into the template copy, not passed as variables.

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

- Template alias = `kind`; `NAME` comes from `to.name`. Created and published via the Resend CLI
  (ids: offer-received `ce27b696-2865-479c-94fe-c26247f77eaf`, offer-accepted `d5509b6a-8fba-4c23-874a-85f5a89f050d`,
  offer-closed `18e3a834-bd34-40f9-aa38-c4ff0cfa2c27`), same style as `licence-approved`, no app links yet.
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
  `offer-reopened` takes {`REQUEST`}. `OTHER` is the other member's first name. Copy says "Sign in to TradeRight",
  no URLs, like the others.
- M3 fallbacks: `NAME` "there"; `REQUEST` "your exchange" (the three exchange-* kinds) / "their request"
  (offer-reopened); `OTHER` "The other member" (confirm-requested, cancelled, where it starts a sentence) /
  "the other member" (completed).
