# GiftCart
A free-first gifting storefront and Cloudflare/Supabase backend. This is a staging build, with fictional catalogue data and test payments disabled by default. It is not ready to accept real orders.

## Implemented
- Responsive React storefront with custom illustrated product assets; catalogue search, category and occasion filtering, text personalisation preview, wishlist, cart and checkout UI.
- Hono Pages API and compatible Workers preview entry.
- SQL migration: durable product/stock/order/payment/outbox records, stock constraints, atomic checkout reservation, idempotent request IDs, owner-scoped order reads, capture event deduplication, expiry, admin adjustment and explicit service-role-only RPC grants. PGlite tests exercise the actual SQL.
- Email/password registration with name, six-digit email verification, resend and password login; server-only access/refresh cookies. Email delivery is disabled until configured.
- Razorpay test order initiation and signed capture webhook; gated off unless all required secrets and explicit checkout setting are present. Unknown creation results fail closed. Late capture recorded for review, no automatic refunds.
- Rule-based product suggestions; an LLM provider has not been connected. Preview lookup does not send customer data to an AI provider.

## Run and test
```sh
npm ci
npm run typecheck
npm test
npm run build
npm run pages:dev
```

Browser script: `node tests/browser-check.mjs` (requires Playwright and a supported Chromium install).
For preview, keep `ALLOW_CHECKOUT=false` and `APP_MODE=staging`.

## Deployment
Apply `supabase/migrations/001_giftcart.sql`, then `supabase/migrations/002_cart_operations.sql`, and `supabase/seed.sql` only to a new empty staging project. Use separate production data and credentials.
Enable Email provider and confirm email in Supabase. Configure custom SMTP in Authentication > Emails > SMTP Settings. Set Confirm sign up template to include {{ .Token }} as a six-digit code (not a confirmation link), set OTP length to six and a short expiry. Verify actual external delivery, confirmation and login using an authorized test address before setting EMAIL_AUTH_CONFIGURED=true in Cloudflare. Keep Google provider disabled. Configure server-side values through Cloudflare environment settings and store confidential keys as secrets:
- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY
- SUPABASE_SERVICE_ROLE_KEY
- RAZORPAY_KEY_ID (test only)
- RAZORPAY_KEY_SECRET
- RAZORPAY_WEBHOOK_SECRET

Use Cloudflare Pages project on the Free plan: `npm run build`, then `wrangler pages deploy dist --project-name <approved-name>`. /api/* alone invokes Pages Functions. For the optional Workers preview, use wrangler.preview.jsonc. Pages deployments must include the built _routes.json with /api/* so API requests reach the backend. Google sign-in is disabled in this build. Schedule `workers/scheduled.ts` in a dedicated Worker or a trusted database cron to expire reservations.

## Still required before full production
Live SMTP-backed email verification and password recovery, Cloudflare redeployment (staging Supabase schema has been deployed and verified; reapply migrations only for a new environment), Razorpay test configuration and end-to-end payment/reconciliation tests, real catalogue and verified delivery rules, authenticated persistent cart merge, customer photo quarantine/validation and private storage, scheduled outbox consumer and notifications, coupon/redemption and capacity/bundle reservation logic, cancellation/returns/refunds and fulfillment, admin analytics, rate-limiting and abuse load tests, backup/restore and operational runbooks. No production payment or shipping claim is enabled. No third-party service credentials have been stored in this source.
