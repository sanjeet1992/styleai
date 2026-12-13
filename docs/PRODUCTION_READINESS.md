# Production readiness report — 13 Dec 2026

## Verdict
**Code-complete MVP, verified offline. Not yet production-ready** until the "Must do" items below are done. None of them need code rewrites; most are configuration and business setup.

## What was verified (in the build sandbox)
| Check | Result |
|---|---|
| D1 migration applies on SQLite 3.53 with FKs on | ✅ 28 tables |
| Demo seed applies | ✅ 6 brands, 43 products, 449 variants, 17 size charts |
| Automated tests (`npm test`) | ✅ 52/52: engines, auth, CSRF, sessions, authorization, catalogue filters/SQL-injection, wishlist/outfits isolation, measurements validation, stylist, try-on privacy and lifecycle, retention, account deletion, affiliate redirects, admin CRUD/whitelisting, CSV import, security headers |
| TypeScript strict across app, server, tests, worker | ✅ 0 errors (with offline React/Next type shims) |
| SSR of every route with real React 19 | ✅ 31 renders, auth guards redirect guests, 404 path works |
| Responsive check (Playwright, Chrome) at 360, 390, 768, 1440 px | ✅ no horizontal overflow, no broken images |

## Not verified here (do on your machine / CI)
The build sandbox had **no npm registry access**, so these have not been run yet:
- `npm install` with the exact versions in `package.json`
- `npx vinext check` / `vinext build` / `wrangler dev` (real Workers runtime)
- ESLint with `eslint-config-next`
- Real browser hydration and client-side interactions (forms, camera) against a running server
- Fonts: Bodoni Moda / Albert Sans load from Google Fonts at runtime (screenshots used fallback serif)

The GitHub Actions CI workflow runs all of these on the first push.

## Must do before launch
1. **Run CI** (lint, typecheck, test, build) and fix anything the real toolchain flags.
2. **Approve Workers Paid plan** (USD 5/month): Free plan's 10 ms CPU limit is too low for SSR + password hashing. 💰
3. **Create Cloudflare resources and secrets** per `DEPLOYMENT.md`. 🔐
4. **Turnstile keys** + Rate Limiting binding in production.
5. **Real catalogue**: join affiliate programmes, import authorised feeds, upload licensed images, deactivate demo items.
6. **Legal**: lawyer review of Privacy Policy / Terms (drafts provided, DPDP Act 2023), affiliate disclosure placement.
7. **Contact email**: replace `hello@styleai.example` and `APP_URL` placeholders.

## Should do soon after
- Choose & contract a virtual try-on vendor; implement its adapter; add a per-user daily try-on cap.
- Transactional email (verification, password reset) — not built yet; needs an email provider (e.g. Cloudflare Email Service / Resend). Password reset is the most visible gap.
- Real analytics (Cloudflare Web Analytics is free and cookieless).
- End-to-end Playwright tests against `wrangler dev` in CI.
- Price/availability freshness job (scheduled feed re-import) once feeds exist.

## Known limitations (honest list)
- Try-on is a labelled placeholder until a vendor is connected.
- Camera try-on shows a translucent placement guide, not live AR; snapshot goes through the normal try-on pipeline.
- Size recommendations use demo charts until brand charts are added in Admin → Size charts.
- No password reset / email verification yet (see above).
- Single-language (English, en-IN).

## Final deployment checklist
- [ ] CI green on GitHub
- [ ] Workers Paid approved
- [ ] D1 created, `database_id` filled in both wrangler configs, `npm run db:migrate:remote`
- [ ] R2 `styleai-media` + `styleai-private` (private confirmed)
- [ ] Queue `styleai-tryon` (+ DLQ) created
- [ ] Secrets: SESSION_SECRET, IP_HASH_SALT, TURNSTILE_SECRET_KEY, ADMIN_BOOTSTRAP_EMAIL
- [ ] Vars: APP_ENV=production, APP_URL, TURNSTILE_SITE_KEY
- [ ] `npm run deploy` + `npm run worker:tryon:deploy`
- [ ] Register admin, remove ADMIN_BOOTSTRAP_EMAIL
- [ ] Custom domain + WAF + Always HTTPS
- [ ] Demo products deactivated, real feed imported
- [ ] Privacy/Terms reviewed
- [ ] Smoke test: register, login, filter, product, size, wishlist, outfit, stylist, try-on upload/delete, account delete, admin import
