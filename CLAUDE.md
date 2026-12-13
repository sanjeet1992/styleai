# CLAUDE.md — working on StyleAI

## Owner preferences
- Explain important decisions in simple Hinglish. Be direct and practical.
- Ask before: creating paid Cloudflare resources, deploying to production, buying a domain, pushing to Git, modifying production data.
- Commit in logical milestones; never push without approval.

## Hard rules (product integrity)
- Never invent real prices, stock, retailers or affiliate URLs. Demo rows must have `is_demo = 1` and be labelled in UI.
- Never present the mock try-on as AI. `MockTryOnProvider` output says "NOT AN AI-GENERATED IMAGE".
- Never estimate body measurements from photos.
- Never hotlink third-party product images. `image_src` must be `/…` or `media/…`.
- Never scrape retailer sites. Data comes from official APIs, authorised feeds, licensed sources or manual imports.
- No AWS / Kubernetes. Cloudflare only.

## Architecture rules
- `src/server/runtime.ts` is the only file that imports `cloudflare:workers`. Everything else takes an `AppContext`.
- Route files in `app/api/**/route.ts` are one-liners: `export const GET = route(handler)`.
- Handlers throw `ApiError`; `route()` converts to JSON. Validate every input with zod (`src/server/validation.ts`).
- Every cookie-auth mutation calls `assertSameOrigin`. Admin handlers call `requireAdmin(req, ctx, minRole)`.
- Admin SQL only uses column names from `src/server/admin-resources.ts` (whitelist) — never from the request.
- Private photos/results: R2 `PRIVATE_UPLOADS`, keys `users/<id>/…`, never returned to clients, served only via `/api/tryon/:id/result` with an ownership check and `cache-control: private, no-store`.
- Delete R2 objects before deleting their DB rows.
- Async Server Components only at page/layout level; nested components receive data as props.
- Every protected PAGE checks auth itself (`requirePageUser` / `requirePageStaff`). Layout guards alone leak data: layouts and pages render concurrently.
- Money is integer paise. Timestamps are ISO UTC text.

## Design system
Tokens in `app/globals.css`: paper `#f2f3ef`, ink `#1c2452`, haldi `#f1b82d`, mist `#dde0ea`, madder (errors), leaf (success). Bodoni Moda (display) + Albert Sans (body). The haldi "tape measure" strip (`.tape`) is the single signature motif. No all-caps eyebrows, no gradients-as-decoration, sentence-case copy.

## Commands
`npm test` · `npm run typecheck` · `npm run lint` · `npm run build` · `npm run db:migrate:local` · `npm run seed:generate`

## Adding things
- New table/column → new file `migrations/000N_*.sql` (never edit applied migrations) + update tests' expectations.
- New admin section → add to `RESOURCES` in `admin-resources.ts`; UI and API pick it up automatically.
- New try-on vendor → implement `TryOnProvider` in `src/server/ai/tryon-provider.ts`, add a branch in `getTryOnProvider`, add a contract test with a fake `fetch`.

## Status log
- 2026-12-13: Deployed to Cloudflare (Workers Free, no card): https://styleai-web.sanjeet-prasad1cpr.workers.dev. Owner rule: no paid resources — photos on KV, PBKDF2 20k. CI + live smoke (`smoke.yml`, runs after every deploy) all green. Deploy = Actions → "Deploy to Cloudflare" → Run workflow.
- 2026-12-13: Initial build. Backend + UI + tests complete. Verified offline (52 tests, SSR of all routes, Playwright at 360/390/768/1440). Not yet run: `npm install`, `vinext build`, `wrangler dev` (no registry access in build sandbox).
