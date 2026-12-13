# StyleAI

AI-powered fashion discovery, virtual try-on and size recommendation, as an **affiliate** platform (no payments, no inventory). It runs fully on **Cloudflare**: Workers + D1 + R2 + Queues + Workers AI + Turnstile.

Initial market: India (INR, en-IN). The code is ready to go worldwide (currency column, locale-aware formatting).

## What's inside

| Area | Status |
|---|---|
| 31 routes: home, explore, men/women/unisex, brands A–Z, brand pages, listing, product detail, try-on, camera try-on, stylist, outfit builder, size guide, wishlist, register/login, account, measurements, about, contact, privacy, terms, affiliate disclosure, admin (overview + 13 sections), 404 / error | ✅ built and SSR-verified |
| Auth: PBKDF2 (100k iterations), hashed session tokens in D1, HttpOnly cookies, CSRF origin check, Turnstile, rate limiting | ✅ tested |
| Catalogue: search, filters (category, brand, size, colour, price, style, occasion), sort, pagination | ✅ tested |
| Smart size engine (brand charts × your measurements × fit preference × garment cut, with confidence + limitations) | ✅ tested |
| AI stylist: picks outfits from **real catalogue rows** within budget; Workers AI writes notes when enabled | ✅ tested (rules mode); Workers AI optional |
| Virtual try-on: consented private upload → queue job → provider → private result, download, delete, auto-retention | ✅ pipeline tested with **labelled mock**; real provider needs a contract |
| Camera try-on: permission flow, live preview, placement guide, snapshot → same pipeline; `BodyTracker` interface for AR later | ✅ built |
| Affiliate: allow-listed redirects `/go/:id`, click tracking (hashed IPs), reporting | ✅ tested |
| Admin: role-based (admin / editor), CRUD for products, brands, categories, retailers, affiliate links, size charts, content, users, messages; CSV import; try-on job, error and audit logs | ✅ tested |
| SEO: metadata, Open Graph, sitemap, robots, JSON-LD (no fake offers for demo items) | ✅ |
| Demo data: 6 fictional brands, 43 products, sample prices, generated SVG placeholders, **all flagged and labelled** | ✅ local/staging only |

## Quick start (your machine)

```bash
npm install
cp .dev.vars.example .dev.vars          # fill SESSION_SECRET, IP_HASH_SALT, ADMIN_BOOTSTRAP_EMAIL
npx vinext check                         # Cloudflare's compatibility check for Next.js → Workers
npm run db:migrate:local
npm run seed:generate && npm run db:seed:local   # demo catalogue (never on production)
npm run dev                              # http://localhost:5173
```

Register with the email in `ADMIN_BOOTSTRAP_EMAIL` and that account becomes the first admin.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | vinext dev server on Workers runtime (Vite) |
| `npm run build` / `npm run deploy` | production build / build + deploy to Workers |
| `npm test` | 52 tests: unit, API, database, auth, authorization, validation, try-on privacy |
| `npm run typecheck` / `npm run lint` | TypeScript strict / ESLint |
| `npm run db:migrate:local` / `:remote` | apply D1 migrations |
| `npm run worker:tryon:deploy` | deploy queue consumer + hourly retention cron |

## Project layout

```
app/                     Next.js App Router pages + thin API route files
src/server/              business logic (framework-agnostic, unit-tested)
  handlers/              request handlers used by app/api/** routes
  ai/                    try-on + stylist provider abstractions
  runtime.ts             the ONLY file importing cloudflare:workers
src/components/          UI (server + client components)
src/lib/                 pure logic: size engine, stylist engine, csv, formatting
migrations/              D1 SQL migrations
workers/tryon-worker/    Queue consumer + retention cron Worker
scripts/                 demo seed generator
seed/demo.sql            generated demo data (local/staging only)
tests/                   node:test suites (SQLite-backed D1 double)
docs/                    architecture, API, security, deployment, domain, costs, readiness
sandbox/                 offline verification harness (not part of the app)
```

## Docs

- [Architecture & decisions](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Security & privacy](docs/SECURITY.md)
- [Cloudflare deployment guide](docs/DEPLOYMENT.md)
- [Custom domain guide](docs/DOMAIN.md)
- [Costs & free-plan limits](docs/COSTS.md)
- [Production readiness report & checklist](docs/PRODUCTION_READINESS.md)
