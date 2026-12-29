# TradeRight → "feels like Facebook" UX backlog

## Context
The goal is for TradeExchange (the `traderight-app` Next.js app) to feel as familiar as Facebook to tradies who live in it every day. Decisions made in this session:
- **Reference:** Facebook app *patterns* (feed, composer, avatars, notifications, Messenger). DESIGN.md (meta.com storefront) supplies type and spacing discipline only. Its pills, black CTAs and flat no-shadow cards are *not* Facebook.
- **Brand:** keep navy `#16244a` and amber `#f4b70a`, and keep TradeRight's own logo and name. No FB blue, no "f" mark and no thumbs-up "Like". `traderight-design.md` (teal) is out of scope for the app.
- **Scope:** a visual re-skin plus core social features (avatars, a notification bell, unread state, photo-first feed, a new-message email, skeletons).
- **Emails:** audited from `docs/email-templates.md` and the send flow only. The template HTML lives in Resend and wasn't reviewed.

Status: P0 slice done on branch `ux/facebook-p0` (2026-12-29), except E6 (ops). ✅ marks done items; E1/E2 are done in code, and their Resend templates are tracked in `docs/email-templates.md`. Open questions below were settled with the recommendations for that slice. Shipping steps: [ship-ux-facebook-p0.md](ship-ux-facebook-p0.md).

## Brutal summary
1. The UI is not the biggest UX loss. The biggest losses are **no unread or notification state anywhere**, **chat messages trigger no email** (offline members miss pickup details), **emails contain no links** ("Sign in to TradeRight"), and **no photos of people** (initial letters only, so there's no trust signal).
2. The current look is a "toolbox" catalogue: a beige canvas, uppercase mono labels, a multi-column card grid, Unicode glyph icons (⌕ ◎ ✉ ☺) and pagination. That reads as an inventory app, not a social app.
3. There's no design-token discipline. Radii vary between 6, 8, 10, 14, 16 and 18px, and there are 9+ hardcoded hexes (`#d6d0c1 #f0eee6 #fdeecb #8a6300 #d7f0e0 #1f6b3e #2a3a60 #cdd4e4 #f2f1ec`). Three separate status maps exist, and Profile shows raw DB enums (`pending`, `cancelled`).
4. Onboarding is the weakest flow. The landing page is one paragraph. Register is a single 7-field page. A licence-pending member stares at a spinner that runs forever, for up to 48h, with nothing to do.
5. Warning: Facebook's density is tuned for endless scrolling, but your loop is transactional (request → offer → accept → chat → confirm). Borrow the *familiarity* and leave out the engagement bait.

## Backlog (P0 = do first)

### Foundations: `app/globals.css`, `app/ui/index.tsx`, `app/layout.tsx`
- ✅ **F1 P0 Tokens.** Set the canvas to a neutral grey (`#f0f2f5`-ish), with white surfaces, a hairline colour, secondary text (`#65676b`-ish) and `shadow-card: 0 1px 2px rgb(0 0 0/.1)`. Radius scale: 6px (button/input), 8px (card), full (avatar/chip). Replace every hardcoded hex. Remove `bg-paper` and `bg-stripes`, except on the profile cover.
- ✅ **F2 P0 Type.** Use one sans font with sentence-case labels. Remove mono uppercase tracked labels (`.field-label`, section headings, chips, timestamps). Keep mono only for part numbers. Scale: 13/15/17/20/24. Consider the system font stack instead of Archivo (it feels native and loads faster).
- ✅ **F3 P0 Icons.** Replace the Unicode glyphs in `app/ui/tabs.tsx`, the header and chat with a real SVG set (`lucide-react` is one small tree-shaken dependency).
- ✅ **F4 P0 Components.** Button: primary (navy), secondary (grey fill `#e4e6eb`), amber reserved for the single "Post" CTA, 36–40px high, 6px radius. Add `Avatar` (photo, falling back to initials on a deterministic colour), `StatusChip` (one map that replaces `BADGE`/`STATUS_TEXT` in `requests/[id]/page.tsx`, `CHIP` in `messages/page.tsx` and `status()` in `profile/page.tsx`), `Skeleton` and `EmptyState`.
- **F5 P1** Drop the hover-lift `translate`/shadow on feed cards and use a background hover tint instead.

### Shell and navigation: `AppChrome` in `app/ui/index.tsx`, `app/ui/tabs.tsx`
- ✅ **N1 P0 Header.** Make it white with a shadow, in three zones. Left: logo and search. Centre: icon tabs (desktop). Right: + Post, Messages (badge), Bell (badge), avatar menu (Profile, Settings, Feedback, Terms, Sign out). Move `SignOut` and the suburb pill out of the bar.
- **N2 P1** Desktop layout at ≥1100px: left shortcuts sidebar (Discover, Map, My requests, My offers, Messages), centre feed at ~680px, right rail with "Your active exchanges" and "Awaiting your confirmation".
- ✅ **N3 P0** Mobile bottom bar: real icons, an unread badge on Messages, and Post as the emphasised centre action.
- **N4 P1** Category chips become a single horizontally scrolling row on mobile. Today they wrap into 3–4 rows.

### Screens
- ✅ **S1 P0 Discover** (`app/exchange/page.tsx`). Switch to a single-column feed of post cards: avatar, first name ✓, "Suburb · 3h · 2.1 km", text, a full-width photo when there is one, "N offers", and an action row [Make offer] [Save]. Put a composer card on top ("What do you need, Sam?"). Replace Prev/Next with "Load more". Add `loading.tsx` skeletons.
- ✅ **S2 P0 Request detail** (`requests/[id]/page.tsx`). Render it like a post permalink. The buyer sees offers styled as comments (avatar, name, price bubble, details, inline Accept). For a seller, the offer form becomes a bottom composer. Remove the navy "REQUEST" spec-table header and the striped "No photo" box. Offers stay private, as today.
- **S3 P1 Post request** (`requests/new/form.tsx`). Use a "Create post" dialog on desktop and a sheet on mobile, with a photo drop-zone instead of the native file input.
- ✅ **S4 P0 Messages** (`messages/page.tsx`). Use Messenger anatomy: circular avatars, bold rows plus a dot for unread, short relative times ("3h"), and a search box.
- ✅ **S5 P0 Thread** (`threads/[id]/chat.tsx` and `page.tsx`). Use 18px bubbles grouped by sender, timestamps only on gaps, "Seen", and a send icon. Collapse the status/confirm/review block into a pinned banner so the chat sits above the fold on phones.
- **S6 P1 Profile and member** (`profile/page.tsx`, `members/[id]/page.tsx`). Add a cover band, a circular avatar overlapping it, the name with ✓, the suburb and a stats row, then tabs (Requests | Offers | Reviews) instead of stacked sections. Add an "Edit profile" secondary button. Move the suburb form to a new Settings page.
- ✅ **S7 P0 Onboarding** (`app/page.tsx`, `register/`, `sign-in/`, `licence/`, `suspended/`). Use a Facebook-login split: brand and value line on the left, a white form card on the right, and an amber "Create new account" button. Give the landing page value props and trust markers. Split Register into 2 steps (account, then licence and suburb). On the Licence page, replace the infinite spinner with a status timeline (Submitted → In review → Verified, ≤48h).
- **S8 P2 Map** (`exchange/map/`). Pins show avatar popups that use the feed-card style.
- **S9 P2 Admin.** Token sweep only.

### Social features (new data)
- ✅ **SF1 P0 Avatars.** Use the unused `user.image` column (`db/schema.ts`). Add upload and circle crop with EXIF stripped via `lib/shrink-image.ts`. Photos are visible to verified members only, and the Blob privacy issue (backlog S2) must be fixed first.
- ✅ **SF2 P0 Notifications.** Add a `notification` table (`userId`, `kind`, `refId`, `readAt`). Create one `notify()` helper that writes the row *and* calls the existing `sendExchangeEmail` (`lib/email.ts`), so every current call site gets both. Add a bell dropdown and a `/exchange/notifications` page, with live badges over a `private-user-{id}` Pusher channel (reuse `lib/realtime.ts`). This also fixes backlog "exchange status doesn't update until reload".
- ✅ **SF3 P0 Unread.** Track a per-participant `lastReadAt` on the thread. It feeds the badge counts, bold rows and "Seen".
- **SF4 P1** Save/bookmark a request.
- **SF5 P1** Keyword and part-number search.

### Emails (`lib/email.ts`, `docs/email-templates.md`, Resend)
- ✅ **E1 P0** Every email gets one primary button that deep-links to the exact screen (request, thread, licence) via `*_URL` vars. `sendTemplate` already leaves `_URL` values unescaped.
- ✅ **E2 P0** Add a `new-message` email, throttled to at most 1 per thread per 30 min while the message is unread (depends on SF3).
- **E3 P1** One shared layout: logo, the other member's avatar and name, a one-line headline, a content card (request snippet and price), the button, preheader text, a plain-text part, and a footer with a notification-preferences link.
- **E4 P1** Pick one product name. Subjects currently mix "TradeExchange" and "TradeRight".
- **E5 P1** Missing emails: welcome-after-approval (first steps), a review reminder (day 10 of 14), a no-offers nudge on a request (48h), and an opt-in weekly "N new requests near you" digest. The digest needs an unsubscribe link (Spam Act 2003).
- **E6 P0 (ops, already in the backlog)** `EMAIL_FROM` is still Resend's test sender. Nothing above matters until it's fixed.
- **E7 P2** Move templates from the Resend dashboard into the repo as React Email, so copy is reviewed, versioned and testable. Tradeoff: a new dependency and a migration of 16 templates.

## Other gaps (not "Facebook", but they hurt the experience)
- There's no Settings page: notification preferences, suburb and account deletion (deletion is already in the backlog) have nowhere to live.
- Licence-pending members hit a dead end for 48h. Consider read-only feed browsing.
- Requests have no "needed by" date, quantity or condition. Offers can't carry a photo.
- There's no first-run guidance after approval.
- There's no PWA or push, so email is the only way to pull members back.
- There's no `loading.tsx` anywhere: navigation shows nothing until the server responds.
- Dark mode: P2.

## Open questions for you (recorded in the doc)
1. Should the header be white (Facebook feel) or stay navy? I recommend white.
2. Should licence-pending members get read-only access to the feed?
3. Should a profile photo be required at verification?
4. Should the email templates move into the repo (E7)?

