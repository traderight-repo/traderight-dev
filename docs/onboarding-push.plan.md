# Plan: open sign-up, casual onboarding, and Web Push

## Decisions (2026-12-31)
- New members get **full access right after sign-up**, with an **Unverified** badge until an admin approves their licence.
- Push uses standard **Web Push** through the `web-push` npm library and our own VAPID keys. No Pusher Beams. Pusher Channels stays for live in-app updates.

## 1. Don't block at sign-up
- **Access rules** (`lib/access.ts`): `pending` members are no longer redirected to `/licence`. `declined` (licence rejected), `suspended` and expired licences still are, because a reviewed "no" still means no.
- **Badge:** `VerifiedBadge` already shows only for verified members. Add an `UnverifiedBadge` (grey, "Unverified") wherever names show: post card, request page, offer cards, chat header, inbox, profile.
- **Banner** for unverified members: "Your licence is being checked — usually within 48 hours." Linked to `/licence`, dismissible per session.
- **Server checks:** the gates that require `verified` for posting, offering and messaging (`lib/exchange.ts` and the thread/Pusher access checks) accept `pending` too. Admin approve/decline is unchanged.
- **Email:** the licence-approved email stays as it is. It now reads as "you're verified" rather than "you're in".
- **Risk:** someone without a licence can trade until an admin declines them. Two things limit this: the badge, and the 48-hour review.

## 2. Onboarding (simple, casual)
A **"Get started" card** at the top of Discover. It ticks itself off from real data, so no new tracking is needed except "dismissed".

| Step | Copy | Done when |
|---|---|---|
| 📸 | Upload your licence — takes 30 sec | a licence photo exists |
| 📍 | Set your suburb so we show stuff near you | `homeSuburb` set |
| 🙂 | Add a photo so people know who they're dealing with (optional) | `image` set |
| 🔔 | Turn on notifications so you don't miss an offer | a push subscription exists |
| 🛠️ | Post what you need, or make an offer | any request or offer |

- **Hiding the card:** it hides when all steps are done, or when the member taps "Hide". That needs one column, `user.onboarding_dismissed_at`.
- **Welcome email:** a new Resend template, `welcome` ("G'day {NAME}, here's how TradeRight works"), sent once after sign-up with the same 5 steps and a button to `/exchange`.
- **Sign-up flow:** register, then go straight to Discover, where the card appears. The licence step is the first item, not a wall.

## 3. Web Push (offers and messages)
- **Pieces to build:**
  - `public/sw.js` (service worker: `push` shows a notification, `notificationclick` opens the link)
  - `app/manifest.ts` (needed for iPhone Add to Home Screen)
  - VAPID keys in Vercel env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- **New table** `push_subscription`: id, user_id (fk, cascade), endpoint (unique), p256dh, auth, created_at.
- **Subscribing:** the "Turn on notifications" button (onboarding step 4, and also in the account menu) asks permission, subscribes, and POSTs to `/api/push/subscribe`. Unsubscribe uses DELETE.
- **Sending:** `notify()` in `lib/notifications.ts` (the one place every alert passes through) calls `sendPush(userId, {title, href})` for new offers and new messages, and later for other kinds as well.
  - Pushes for messages aren't throttled like the email (one per 30 minutes), because pushes are cheap and expected.
  - A subscription that comes back 404 or 410 is deleted.
  - Errors never block the action that triggered them.
- **iPhone:** push works only after the site is added to the Home Screen (iOS 16.4+). On iPhone, the onboarding step shows "Tap Share → Add to Home Screen, then open TradeRight from your Home Screen" before showing the button.
- **Privacy:** the push text is the same as the notification title (name plus a 20-character snippet). No message bodies.

## Order of work
1. Open access + badge + banner, with tests for the access rules. This is small and unblocks people.
2. Onboarding card + `welcome` template.
3. ✅ Web Push (code done on `feat/web-push`): migration `0009`, `public/sw.js`, `app/manifest.ts` + `app/apple-icon.tsx`, `/api/push/subscribe`, `lib/push.ts` called from `notify()` (every kind) and `notifyNewMessage()`. The 🔔 step is optional, because iPhone needs a Home Screen install first.
   - [x] VAPID keys set in Vercel (Production + Preview), 2026-12-31.
   - [x] Migration `0009` is on production (2026-12-31). Prod shares the `.env.local` database; see the backlog item on splitting it.
   - [ ] Test on Android Chrome, desktop, and an iPhone home-screen install.

## Not now
SMS fallback, a native app (NVP-03), and per-type notification settings. Add those if members ask.
