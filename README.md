# GiftCart

GiftCart is a staging storefront built with React, Cloudflare Pages Functions and Supabase. The catalogue and inventory are fictional. Staging checkout reserves sample stock and can mark a reservation as confirmed for testing. The flow does not collect card details, delivery addresses or payments.

## Run the checks

Node.js 22 or later is required.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The database tests apply the actual migrations to an isolated PostgreSQL engine using PGlite. They cover price calculation, stock limits, rollback, idempotency, cancellation, expiry, cart versioning, order ownership and administrative permissions. PGlite serializes queries on its connection. The last-item test exercises simultaneous application submissions. For two independent database connections, set the GIFTCART_POSTGRES_BIN variable to the bin directory of a local PostgreSQL installation, then run node tests/postgres-concurrency.mjs. It starts a fresh loopback-only server in the operating system temporary directory and shuts it down after verification.

For the browser and Cloudflare Pages smoke test, install Playwright Chromium, then run the browser check after the build. Use an existing browser installation by setting `PLAYWRIGHT_BROWSERS_PATH`. Set your cache and temporary directories before downloading dependencies if your environment requires a specific drive.

```sh
npx playwright install chromium
node tests/browser-check.mjs
```

The smoke test starts local Cloudflare Pages and a loopback RPC adapter backed by the freshly migrated PostgreSQL engine. It verifies routing and headers, mobile browsing, keyboard interaction and the staging order flow. The adapter does not exercise hosted Supabase authentication or PostgREST.

## Start against Supabase staging

1. Use an isolated empty Supabase project. Apply the migrations in `supabase/migrations` in order, then apply `supabase/seed.sql`. When using a local Supabase CLI project, run the equivalent local migration and seed flow. The restored migrations define a new `giftcart` schema and must be reconciled with prior RPCs and data before applying to an existing project.
2. Copy `.dev.vars.example` to the ignored `.dev.vars` file. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from the isolated project. Keep the service key on the server. Leave staging flags off in any shared production configuration.
3. Set `STAGING_CHECKOUT=true` only for a staging environment with lifecycle tests enabled. For account testing, create confirmed staging-only Supabase Auth users using the dashboard, then enable `STAGING_ACCOUNT_LOGIN`. Public user registration and email delivery are outside this staging flow. An operator can add an authorized staging user's Auth UUID to `giftcart.admins` to test inventory changes.
4. Run `npm run build` and `npm run pages:dev`. Visit the URL Wrangler prints. A configuration without Supabase can browse the demo catalogue.
5. For an optional Workers preview, run `npx wrangler dev --config wrangler.preview.jsonc`. The preview routes the API and serves the SPA from the asset binding.
6. Test expiry with a test reservation. Wait for it to expire and invoke the scheduled Worker locally with Wrangler's scheduled testing mode, or call `gc_expire` from the staging SQL editor. For a hosted staging schedule, use `wrangler.scheduled.jsonc` and supply its staging server bindings through Cloudflare. It runs every five minutes and processes up to 100 due reservations per run.

Pages serves the Vite build from `dist`. Vite copies `public/_routes.json` and `public/_headers` into that directory. API responses set their own cache and content-type headers. Confirm that a new staging deployment receives these files before promoting it.

## Rebuilt architecture

The original database migrations, seed, Worker entry points and referenced tests were unavailable in the GitHub and deployed build examined during the audit. The replacements implement the current catalogue, cart and staging-order contracts. The Pages API uses server-only database RPCs. The database locks product rows in ID order during stock reservation, scopes orders to a server-established owner, checks admin membership for inventory updates, and restricts RPC execution to the service role. Staging order confirmation records a test lifecycle event and keeps the inventory allocation.

## Production decisions

- Select a payment and refund approach within the approved service boundary. Online payment, capture, webhook handling and fulfillment in this branch are disabled.
- Decide how to deliver account recovery and transactional email before enabling customer registration.
- Verify real catalogue data, pricing, tax, privacy and retention requirements, delivery estimates, returns and fulfillment.
- Validate on a fresh hosted Supabase staging project. Verify scheduled expiry, Supabase session handling, and deployed RPC access before production.
- Review recovered or existing database state, migration compatibility, backups and rollback before applying migrations to a live database. Deploy to an isolated Cloudflare staging environment before promoting anything to the live project.
