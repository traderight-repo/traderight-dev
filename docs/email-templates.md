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
