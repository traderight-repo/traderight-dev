# Plan: TradeExchange UI + screen flow (from the design prototype)

**Source design**: `docs/TradeRight TradeExchange.html` (bundled prototype; markup lives in the `__bundler/template` script)
**Source PRD**: `.claude/prds/tradeexchange-phase-one.prd.md` · **Builds with**: `tradeexchange-m2-exchange-loop.plan.md`

## Context
The prototype defines TradeRight's look and app shell, but its flow is the superseded seller-listing model (Discover surplus feed, "Post Surplus", Reserve modal with payment method). Decisions (user, 2026-12-10):
1. **PRD flow, design's look**: requests → offers → accept → chat, mapped onto the design's screens.
2. **Restyle all M1 screens** with the design system before building M2 screens.
3. **Real radius map**: filter requests by km around the member, as in the design's Map tab.

## Design system (extracted from the prototype)
| Token | Value | Use |
|---|---|---|
| `navy` | `#16244a` (deep `#16203a`, `#0f1a34`; inputs `#1f2f57`, borders `#33436b`) | Onboarding background, top bar, primary text, primary buttons |
| `amber` | `#f4b70a` (dark `#b8850a`) | "TR" brand tile, accents, labels on navy, CTAs on navy |
| `paper` | `#eceae2` page; `#f7f6f1` / `#fff` cards; borders `#e2ddd0` / `#e9e5da` | App background and cards |
| `muted` | `#5a6478`, `#8a92a3`; `#9aa4bd` on navy | Secondary text |
| `ok` | `#1f8a4c` | ✓ VERIFIED badges, success toasts |
| Fonts | **Archivo** (400–900) body/headings; **IBM Plex Mono** for uppercase letter-spaced labels, part numbers, prices | `next/font/google` |
| Shape | 10px radius inputs/cards, 44px "TR" logo tile, subtle 135° stripe on navy, fade/spin animations | |
| Brand line | "TRADERIGHT · The Toolbox In Your Pocket"; app title "TradeExchange · Beta" | |

Implement as Tailwind v4 `@theme` tokens in `app/globals.css` (replacing the Geist/zinc defaults and the dark-mode block; the design is light-only with navy chrome); fonts swapped in `app/layout.tsx`.

## Screen flow (design screen → PRD screen)
```
Onboarding (navy, full-bleed)             App chrome: top bar (TR logo, "TradeExchange · Beta", search, suburb pill, bell)
  /register, /sign-in, /forgot-password,   + tabs Discover · Map · Post · Messages · Profile (mobile: bottom bar)
  /reset-password, /licence ("Verifying…" → "Under review, within 48h"), /suspended
        │ verified
        ▼
Discover /exchange ──── open requests near you, radius control, category chips,
   │                     empty state "No matches within N km — widen the radius"
   ├─▶ Map /exchange/map ─── requests pinned at suburb centroids, YOU marker, radius 1–50 km
   ├─▶ Request detail /exchange/requests/[id]  (design "Item details": photo, spec sheet = category / part no. /
   │      suburb / distance, buyer card with ✓ VERIFIED)
   │      • others: "Make an offer" sheet (design "Reserve modal" → price, details, pickup suburb; no payment/delivery)
   │      • buyer: offers list → Accept (confirm sheet) → toast "Offer accepted"
   ├─▶ Post /exchange/requests/new  (design "Create listing" → "Post a request": photo, part number,
   │      category parts/tools/equipment/hire, description, pickup suburb)
   ├─▶ Messages /exchange/messages (accepted-offer threads) ─▶ Chat /exchange/threads/[id]
   │      (contextual header with request + price, system message "Offer accepted — agree the pickup point here")
   └─▶ Profile /exchange/profile (name, ✓ VERIFIED, suburb, my requests, my offers; ratings in M3)
Admin (/admin, /admin/users/[id]): same tokens, navy bar "TradeRight Admin", no member tabs
```
From the design, **not built**: Reserve payment/delivery fields, "Skip — just browsing" guest mode, company field, watchlist "Save as alert", Review modal (M3), Notifications screen (M3; M2 sends emails), currency/distance switchers (AUD and km fixed).

## Radius map
- **Location model (privacy)**: members pick a **home suburb** from a bundled Perth/Peel suburb list with centroid lat/lng (`lib/suburbs.ts`, generated once from ABS Suburbs & Localities 2021 centroids). No runtime geocoding API, no browser GPS, no exact addresses; the pickup point is agreed in chat.
- **Data**: `user` gains `homeSuburb`, `homeLat`, `homeLng` (register gets a suburb picker; existing members get a one-time "Set your suburb" prompt on `/exchange`). `exchange_request` stores the pickup `suburb`, `lat`, `lng`; `region` stays for admin filtering. This replaces the region-first ordering in the M2 plan.
- **Query**: haversine in SQL, `WHERE distance_km <= :radius ORDER BY distance_km, created_at DESC`; default 15 km, range 1–50 km, kept in `searchParams` so Discover and Map share it.
- **Map UI**: Leaflet + OpenStreetMap tiles (`leaflet`, `react-leaflet`, client-only via `dynamic(..., { ssr: false })`); radius circle around the member's suburb; pins at request suburb centroids, grouped with a count when they share a suburb; OSM attribution shown. Tradeoff: Leaflet is small (~40 KB gz) and needs no API key; move to a paid tile provider if traffic grows past OSM's usage policy.

## Tasks
1. **Theme**: tokens + fonts; shared pieces in `app/ui/` (`BrandMark`, `NavyShell` for onboarding pages, `AppChrome` with top bar + tabs, `Card`, `Button` primary/amber/ghost, `Field` with mono label, `VerifiedBadge`, `Toast`). Keep existing form logic, labels and aria attributes unchanged.
2. **Restyle M1 screens**: register, sign-in, forgot/reset password, licence (add the design's "Verifying…"/"Under review" states), suspended → `NavyShell`; admin queue and member detail → light cards with a navy admin bar. Validate: vitest + `e2e/gating.spec.ts` still pass (they select by role/label).
3. **Suburbs**: `lib/suburbs.ts` + `findSuburb()`; suburb combobox on register, validated server-side in `validateMember`; one-time prompt for existing members; migration for the new `user` columns (test branch first).
4. **App chrome + Discover**: M2 Task 4 inside `AppChrome`, radius instead of region grouping.
5. **Post / Request detail / Offer sheet / Accept**: M2 Tasks 5–6 in the design's style (offer = bottom sheet on mobile, modal on desktop).
6. **Messages + Chat**: M2 Task 7 with the design's inbox, contextual header and system messages.
7. **Map**: `/exchange/map` Leaflet radius view.
8. **Profile**: basic profile (M3 adds ratings and reviews).

## Verification
- `npx tsc --noEmit`, `npm run lint`, `npm test`, `npx playwright test`, `npm run build`.
- Browser (mobile 390×844 and desktop 1280×800): walk every screen above beside the prototype opened locally.
- Accessibility: amber on navy and navy on paper pass WCAG AA; amber `#f4b70a` on white does not, so never use it for text on light backgrounds (use navy, or `#b8850a` for large text only).
- Map: the radius changes the Map pins and the Discover list identically; no request reveals a location finer than a suburb centroid.
