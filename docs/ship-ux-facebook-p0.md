# Shipping the Facebook-pattern P0 (`ux/facebook-p0`)

## Already done (no action needed)
- Code is on local branch `ux/facebook-p0` in 5 commits (`65b9bee` → `79333e0`), **not pushed**.
- Gate is green on the Neon **test** branch: tsc, lint, vitest 120/120, `next build`, Playwright e2e 9/9.
- Migration `0006` is applied to the **test** branch only.
- Resend: `new-message` template is created and published. The other 15 templates have buttons with working fallbacks. Backups are in `../../resend-backup-2026-12-29/`.

## Your steps, in order

1. **Sender address (Vercel).** The CLI requires your own confirmation for this:
   ```sh
   vercel env rm EMAIL_FROM production --confirm-name EMAIL_FROM
   vercel env rm EMAIL_FROM preview --confirm-name EMAIL_FROM
   printf 'TradeRight <noreply@mail.traderight.io>' | vercel env add EMAIL_FROM production
   printf 'TradeRight <noreply@mail.traderight.io>' | vercel env add EMAIL_FROM preview
   ```
2. **Two decisions.**
   - Email links fall back to `https://traderight-dev.vercel.app`. Is that the production URL? If not, ask Claude to update the templates.
   - Should the account-suspended email's button go to `/suspended` instead of `/licence`?
3. **Look at one email.** In the Resend dashboard, go to Emails and open the `delivered@resend.dev` sends (`new-message`, `offer-accepted`).
4. **Push and preview.**
   ```sh
   git push -u origin ux/facebook-p0
   ```
   Open the PR, then click through the Vercel preview.
5. **Back up production.** Turn on Neon point-in-time restore, or snapshot the prod branch.
6. **Migrate production.** Migration `0006` is additive, so the old code keeps working.
   ```sh
   DATABASE_URL_UNPOOLED='<prod unpooled url>' npm run db:migrate
   ```
7. **Merge and deploy.**
8. **Move old photos to the private store.** Run this after the deploy, because the old code still reads public URLs.
   ```sh
   node --env-file=.env.local scripts/privatise-photos.mjs          # dry run: check counts
   node --env-file=.env.local scripts/privatise-photos.mjs --apply  # writes privatise-photos-<time>.json
   ```
   Keep the JSON log, which lists old → new URLs.
9. **Smoke test on a phone.**
   - Send yourself a password reset, and check it comes from `mail.traderight.io`.
   - Then: register → post a request → offer from a second account → accept → chat → confirm.
   - Check the bell, the Messages badge, emails, avatars and request photos.

## Rollback
- **Code:** revert the merge commit. The schema can stay, because it's additive.
- **Emails:** restore the templates from `resend-backup-2026-12-29/`.
- **Photos:** use the JSON log from step 8. The public blobs are deleted, so restoring means copying each private blob back to the public store.

## Known gaps (in the backlog, not blockers)
- Mobile thread-header links are 24px tall, not 44px.
- The first commit doesn't build on its own (it needs `lib/photos.ts` from the next one). Squash-merge avoids this.
- The unread badge updates on the next navigation.
- Chat opens 2 Pusher connections.
- "Load more" goes to the next page.
- There's no Settings page.
