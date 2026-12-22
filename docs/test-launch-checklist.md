# Test launch checklist (before traderight.io)

> Partly superseded: `mail.traderight.io` is verified in Resend (2026-12-22), so the test-sender steps no longer apply once `EMAIL_FROM` is set. Open work: `docs/backlog.md`.

Goal: run the whole app end to end on the Vercel URL, every email included, before we own the domain.

**Email without a domain.** `EMAIL_FROM` stays on Resend's test sender (`…@resend.dev`). That sender delivers real
mail **only to the Resend account owner's address**. Every other test account uses Resend's simulated addresses:
- `delivered@resend.dev` simulates a delivered email.
- `bounced@resend.dev` simulates a bounce.
- A `+label` gives each account its own address.

You check those emails in the Resend dashboard under **Emails**, which shows status and the variables sent.
No code change is needed; when the domain is ready only `EMAIL_FROM` changes (part D).

## A. Setup (one time)

- [ ] Deploy `m4-pilot-readiness` to the Vercel **production** deployment, on its `*.vercel.app` URL. Vercel runs cron
      jobs on production only.
- [ ] Production database: turn on Neon point-in-time restore, then `npm run db:migrate` (migration 0005, additive).
      Ask Claude to run it, or run it yourself.
- [ ] Vercel env vars (Production):
  - [ ] `BETTER_AUTH_URL` = the exact vercel.app URL, with no trailing slash. Invite, verify and reset links are built
        from it.
  - [ ] `EMAIL_FROM` stays on the resend.dev sender.
  - [ ] `CRON_SECRET`: random, 32 characters or more (`openssl rand -hex 32`).
  - [ ] `NEXT_PUBLIC_SENTRY_DSN`: from the new Sentry project. Redeploy after adding it, because it's read at build time.
  - [ ] The existing vars are still set: `RESEND_API_KEY`, `DATABASE_URL`, Pusher, Blob, `BETTER_AUTH_SECRET`.
- [ ] Resend: create and **publish** these templates (style and fallbacks in `email-templates.md`):
  - `pilot-invite` {NAME, INVITE_URL, DAYS}
  - `licence-expiring` {NAME, EXPIRES}
  - `licence-expired` {NAME, EXPIRES}
- [ ] Sentry: alert rule "email me on every new issue".
- [ ] Test accounts. These count in metrics, so delete them before the real pilot:

| Role | Email | Gets real mail? |
|---|---|---|
| Admin | Resend account owner's address | yes |
| Buyer | `delivered+buyer@resend.dev` | Resend log only |
| Seller | `delivered+seller@resend.dev` | Resend log only |
| Invites | `delivered+wl1@resend.dev`, `+wl2`, … | Resend log only |
| Bounce | `bounced@resend.dev` | Resend log only |

To get the first invite codes, use admin → **Invites** → create codes, then open the link yourself.

## B. Emails: each must show "Delivered" in the Resend log with the right variables

| Template | How to trigger it | Pass |
|---|---|---|
| `verify-email` | register an account | [ ] |
| `reset-password` | forgot password on the **owner** account; click the link from your inbox | [ ] |
| `licence-approved` | approve the seller (expiry date required) | [ ] |
| `licence-declined` | decline a licence with a reason; the reason appears in the email | [ ] |
| `account-suspended` / `account-restored` | suspend, then restore, a member | [ ] |
| `offer-received` / `offer-accepted` / `offer-closed` | buyer posts a request, 2 sellers offer, buyer accepts one | [ ] |
| `offer-reopened` | cancel the accepted exchange so the other offers reopen | [ ] |
| `exchange-confirm-requested` / `exchange-completed` | one side confirms, then the other | [ ] |
| `exchange-cancelled` | cancel an exchange | [ ] |
| `licence-expiring` | see the steps below | [ ] |
| `licence-expired` | see the steps below | [ ] |
| bounce | invite `bounced@resend.dev`. Expect "Bounced" in the Resend log; the app shows no error, because failures are only logged | [ ] |

Licence expiry steps:
1. On the seller's admin page, set the expiry to today + 10 days.
2. Run:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://<app>.vercel.app/api/cron/licence-expiry`
   Expect one `licence-expiring`. Run it again and expect no second email.
3. Set the expiry to yesterday in the Neon SQL editor (the form only accepts future dates):
   `update "user" set licence_expires_at = current_date - 1 where email = 'delivered+seller@resend.dev';`
4. Run curl again. Expect the seller back to `pending`, one `licence-expired` email, the "(automatic)" audit row on
   their admin page, and `/licence` explaining why.
5. Without curl, the cron runs itself daily at 06:07 Perth (22:07 UTC). Check Vercel → Cron Jobs after the first night.

## C. Flows (iPhone Safari, Android Chrome, desktop)

**Solo run (one person, 3 accounts).** Logins are in `~/traderight-test-logins.txt`:
- admin: `mytraderight@gmail.com`
- seller: `delivered+seller@resend.dev`
- buyer: `delivered+buyer@resend.dev`

Seller and buyer start `pending`. Use a normal window for the admin, a private window for the seller and another
browser for the buyer. Any photo works as a licence. Sign-in allows only a few attempts a minute per device
(429 after that).
1. Seller and buyer: sign in, then upload a licence photo.
2. Admin: approve both from the queue, each with an expiry date about a year out.
3. Run a full exchange:
   1. Buyer posts a request.
   2. Seller offers.
   3. Buyer accepts.
   4. Both chat.
   5. Both confirm.
   6. Both review.
4. Seller reports the buyer; admin handles it.
5. Seller sends feedback; admin marks it done.
6. Register as `delivered+wl1@resend.dev` with no code: the account is created.
7. Make a code, open it, withdraw it, then reload: it's refused.
8. Set expiry dates for the existing verified members.
9. Check every email in part B and the metrics funnel.

- [ ] `/register` with no code shows the sign-up form, and an account can be created without a code.
- [ ] Codes:
  - [ ] A made-up code is refused.
  - [ ] A withdrawn code is refused.
  - [ ] A used code is refused.
  - [ ] A good code is carried into the form and recorded on the account.
  - [ ] You can't register without ticking terms.
  - [ ] Expired code: check it in the unit tests, because you'd have to wait 14 days.
- [ ] Register → upload licence photo → admin approves with an expiry date → the photo is purged → `/exchange` opens.
- [ ] Full exchange between buyer and seller:
  1. Post a request.
  2. Make an offer.
  3. Accept it.
  4. Chat (messages arrive live).
  5. Both sides confirm.
  6. Both sides review.
- [ ] Report a member or listing, then handle it in admin moderation.
- [ ] Feedback:
  - [ ] Footer "Send feedback" on any page: it shows in `/admin/feedback` with that page's path, and the menu badge
        counts it. Mark it done.
  - [ ] The 11th message in a day is refused.
- [ ] `/terms` and `/privacy` show the draft banner, and the footer links work.
- [ ] `/admin/metrics` invite funnel matches what you did (invited, registered, verified, active, completed).
- [ ] Sentry:
  1. Open the app in Chrome.
  2. In the DevTools console run `setTimeout(() => { throw new Error("sentry test") })`.
  3. The issue arrives in Sentry within a minute, with no email, cookie or IP attached.
- [ ] Playwright against the deployment: `E2E_BASE_URL=https://<app>.vercel.app npx playwright test`.
      **Only against a preview that uses the TEST database**, because the suite creates and deletes data. Never point
      it at production.

## D. Before inviting real electricians (blocked on traderight.io)

- [ ] Get whoever controls the `traderight.io` DNS to add the Resend records for `mail.traderight.io` (SPF, DKIM,
      DMARC). They don't need to give you access. Verify the domain in Resend.
- [ ] Set `EMAIL_FROM="TradeRight <noreply@mail.traderight.io>"` and redeploy. Send one of each template to a Gmail
      and an Outlook address, and check none land in spam.
- [ ] Optionally add a custom domain (for example `app.traderight.io`) in Vercel, then update `BETTER_AUTH_URL`.
      Old invite links built on the vercel.app URL still work, as long as that URL stays live.
- [ ] Terms and privacy text reviewed; change `TERMS_VERSION` in `lib/terms.ts`.
- [ ] Delete the `@resend.dev` test accounts so they don't skew pilot metrics.
- [ ] Point the `traderight.io` "Join" links at `/register`.
- [ ] Then work through the rest of `pilot-runbook.md` → "Before launch".
