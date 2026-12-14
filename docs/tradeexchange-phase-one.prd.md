# TradeExchange — Phase One (TradeRight platform)

## Problem
Independent licensed electricians in Perth regularly hit three costs: a job stalls because a part is unavailable or the supplier is closed (forcing a return visit and a later invoice); wholesale prices erode margin on jobs already quoted; and surplus stock sits unused in vans and sheds as dead cash. Existing channels don't fix this — wholesalers keep business hours and full markup, and Facebook Marketplace / eBay are unverified, full of non-trade buyers, and too slow for same-day needs.

## Evidence
- Assumption — needs validation via user interviews with Perth electricians and waitlist sign-up data from traderight.io.
- Persona quotes in the July PRDs (PRD-003 "Dave", "Alex") are illustrative, not real user research.

## Users
- **Primary**: Licensed electricians and small electrical contracting businesses in the Perth metro area. The trigger is either a missing item mid-job (buyer) or a request matching stock they already hold (responder).
- **Not for**: Apprentices, unlicensed workers, DIY/retail buyers, other trades, members outside Perth during the pilot.

## Hypothesis
We believe **a verified, buyer-driven request-and-offer exchange** will **help electricians source parts faster and cheaper and turn surplus stock into cash** for **licensed electricians in Perth**.
We'll know we're right when **TBD% of requests receive at least one offer within TBD hours, and TBD% of accepted offers are confirmed complete by both parties**.

## Success Metrics
| Metric | Target | How measured |
|---|---|---|
| Requests receiving ≥1 offer | TBD — set after pilot launch baseline | Request/offer records |
| Median time to first offer | TBD | Request/offer timestamps |
| Accepted offers mutually confirmed complete | TBD | Completion records |
| Verified members in Perth | TBD | Admin verification records |
| Time from registration to verification | ≤ 48 hours | Registration vs. approval timestamps |
| Repeat participation (members with ≥2 exchanges) | TBD | Transaction history |

## Scope
**MVP** — A mobile-first web experience where a Perth electrician can:
1. Register once as a TradeRight member (one identity reused by future modules).
2. Upload a photo of their electrical licence; an admin checks it and upgrades the account to verified from the admin dashboard within 48 hours. Account states: pending / verified / declined / suspended. Licence images are purged once the admin has verified the profile.
3. Post a request (part number if known, description, optional photo, category — parts, tools, equipment or hire — and general location).
4. See requests from other verified members in their area.
5. Respond with an offer (price, item details, approximate pickup suburb).
6. Compare offers and accept one; all others close automatically and their senders are notified.
7. Message the selected member privately and share an exact pickup point only after acceptance.
8. Confirm completion (both parties), or record cancelled / did not proceed and optionally reopen the request.
9. Leave a 1–5 star rating and optional comment, hidden from the other party until both submit or the review window closes. Buyer and seller ratings are tracked separately.
10. View a profile showing verified status, completed exchanges and buyer/seller ratings.

Plus: an admin dashboard (verification queue, suspensions, request and offer moderation, flagged reviews, disputes), notifications for new offers / acceptance / completion, and a basic activity metrics view.

**Out of scope**
- TradeMart seller listings — a later module; Phase One is buyer-driven only.
- Payments, escrow, credit — members settle directly.
- Rental contracts and deposits — hire requests use the same request flow only.
- TradePro, TradeBuy, TradeForum, TradeRules and other modules — future phases.
- Automated licence lookups — manual admin verification for the pilot.
- Photo ID and selfie checks — licence photo only for the pilot (a change from the November briefs).
- Apprentices, business/employee accounts, other trades, other cities and countries.
- Native iOS/Android apps — evaluate after the pilot.

## Delivery Milestones
<!-- Business outcomes, not engineering tasks. /plan turns each into a plan. -->
<!-- Status: pending | in-progress | complete -->

| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Foundation | Electricians can register, upload a licence and be verified by an admin from the dashboard | in-progress | `.claude/plans/tradeexchange-m1-foundation.plan.md` |
| 2 | Core exchange loop | Verified members can post requests, see local requests, make offers, accept one and message privately | complete | `.claude/plans/tradeexchange-m2-exchange-loop.plan.md` |
| 3 | Trust and measurement | Mutual completion, blind reviews, profiles, admin moderation and the metrics view work end to end | complete | `.claude/plans/tradeexchange-m3-trust-measurement.plan.md` |
| 4 | Perth pilot | Real verified electricians in Perth use it; defects fixed and feedback incorporated | in-progress | `.claude/plans/tradeexchange-m4-perth-pilot.plan.md` |

Next phase: open beta across Australia, see [open-beta-tasks.md](open-beta-tasks.md).

## Open Questions
- [ ] Why now — what changed that makes this the right time? (not stated in any brief)
- [ ] Numeric success targets (offer rate, time to first offer, completion rate) — set after pilot baseline?
- [ ] Which legal entity owns the IP (existing Singapore company or another)? Must be settled before agreements are signed.
- [ ] How does registration connect to the existing traderight.io website and its launch enquiries?
- [ ] What does the admin check the licence photo against (e.g. the WA licensing register), and what happens to a declined applicant?
- [ ] After licence images are purged, which verification record is kept (licence number, expiry, date verified, verifying admin)?
- [ ] What happens when a member's licence expires?

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Too few members in Perth for requests to get offers (cold start) | High | High | Concentrate launch in one area; seed with known electricians; track offer rate from day one |
| Licence photo alone is forged or belongs to someone else | Medium | High | Admin checks licence status against the official register; suspend on dispute |
| Verification backlog exceeds 48 hours | Medium | Medium | Measure time to verify; keep the admin queue simple |
| Off-platform payment disputes harm trust | Medium | Medium | Clear terms that payment is between members; dispute flag; reviews |
| Sensitive licence images retained or exposed | Low | High | Purge on verification; restrict admin access; audit admin actions |
| Unclear IP ownership delays agreements or investment | Medium | High | Resolve the owning entity before build starts |

---
*Status: DRAFT — requirements only. Implementation planning pending via /plan.*
*Sources: TradeRight Brief No 1 and Strategy Brief (Nov 2026) supersede the July PRD-1/PRD-2 seller-listing model.*
