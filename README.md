# GiftCart

This repository contains the saved Cloudflare Pages release that matches the live GiftCart site at https://giftcart-shop.pages.dev.

## Release layout

- `dist/`: exact prebuilt frontend assets and Cloudflare Pages advanced-mode Worker from the live release.
- `backend-source/functions/api/[[route]].ts`: recovered TypeScript API source from the matching release family. The deployed Worker in `dist/` is authoritative; this source has not been proven byte-identical to that bundle.
- `wrangler.jsonc`: non-secret Pages configuration.

The frontend is supplied as the deployed build, not a verified editable React source tree. Do not run a separate frontend build over `dist/`. Supabase data, project configuration and secrets are not stored in this repository. Database migrations for the live project were not recovered from the release bundle; do not apply old staging migrations to production.

## Verify and deploy

Use Node.js and npm. Run `npm install`, then `npm run verify`. To preview locally use `npm run dev`. To deploy the saved release with your authorized Cloudflare account use `npm run deploy`.

Configure required Supabase bindings in Cloudflare, never in Git. Keep service-role keys server-side. This repository contains no credentials. Payment and account capabilities depend on the existing service configuration.
