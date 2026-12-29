# Shipping the Facebook-pattern P0 (`ux/facebook-p0`)

## Already done (no action needed)
- Code is on local branch `ux/facebook-p0` in 5 commits (`65b9bee` → `79333e0`), **not pushed**.
- Gate is green on the Neon **test** branch: tsc, lint, vitest 120/120, `next build`, Playwright e2e 9/9.
- Migration `0006` is applied to the **test** branch only.
- Resend: `new-message` template is created and published. The other 15 templates have buttons with working fallbacks. Backups are in `../../resend-backup-2026-12-29/`.

## Your steps, in order

1. ✅ **Sender address (Vercel), done 2026-12-29.** `EMAIL_FROM=TradeRight <noreply@mail.traderight.io>` is set for Production and Preview. It takes effect on the next deploy.
2. ✅ **Decisions.**
   - Email button fallbacks stay on `https://traderight-dev.vercel.app` while the app lives there. `traderight.io` is the marketing site for now: `/exchange` and `/licence` return 404 on it. See "When the app moves to traderight.io" below.
   - The account-suspended email's button stays on `/licence`.
3. **Look at one email.** Both test sends show `delivered` (checked 2026-12-29); approving the look is yours. In the Resend dashboard, go to Emails and open the `delivered@resend.dev` sends (`new-message`, `offer-accepted`).
4. ✅ **Push and preview.** PR #1; preview Ready, signed-out pages 200, no blob URLs.
   ```sh
   git push -u origin ux/facebook-p0
   ```
   Open the PR, then click through the Vercel preview.
5. ✅ **Back up production.** Neon branch `pre-ux-p0-2026-12-29` (`br-damp-surf-bkrgsb74`) of `main`, 2026-12-29. Turn on Neon point-in-time restore, or snapshot the prod branch.
6. ✅ **Migrate production.** Applied 2026-12-29; columns and `notification` table verified. Migration `0006` is additive, so the old code keeps working.
   ```sh
   DATABASE_URL_UNPOOLED='<prod unpooled url>' npm run db:migrate
   ```
7. ✅ **Merge and deploy.** Squash-merged as `1c35bd3`; production deploy Ready 2026-12-29, no error logs.
8. ✅ **Move old photos to the private store.** Moved 5 request photos, 0 avatars; re-run found 0. Log: `../privatise-photos-logs/privatise-photos-2026-12-29T12-38-33-490Z.json`. Run this after the deploy, because the old code still reads public URLs.
   ```sh
   node --env-file=.env.local scripts/privatise-photos.mjs          # dry run: check counts
   node --env-file=.env.local scripts/privatise-photos.mjs --apply  # writes privatise-photos-<time>.json
   ```
   Keep the JSON log, which lists old → new URLs.
9. **Smoke test on a phone.**
   - Send yourself a password reset, and check it comes from `mail.traderight.io`.
   - Then: register → post a request → offer from a second account → accept → chat → confirm.
   - Check the bell, the Messages badge, emails, avatars and request photos.

## When the app moves to traderight.io
1. Add the domain (or `app.traderight.io`) to the Vercel project `traderight-dev`, and add its DNS record.
2. Set `BETTER_AUTH_URL` for production to the new origin. `appUrl()` in `lib/notifications.ts` builds every `*_URL` from it.
3. With the Resend CLI, change the `*_URL` fallbacks in the 15 templates from `https://traderight-dev.vercel.app` to the new origin, then publish. The list is in `docs/email-templates.md`.
4. Send a password reset and one exchange email to yourself, and click the buttons.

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
