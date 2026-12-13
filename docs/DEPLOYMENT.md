# Cloudflare deployment guide

## TL;DR (how it is deployed today)
GitHub → Actions → **Deploy to Cloudflare** → Run workflow. It installs, tests, creates/reuses D1 + KV + Queues (`scripts/cf-bootstrap.mjs`), applies migrations, loads the demo catalogue only into an empty DB, deploys both Workers, sets secrets, then **Live smoke test** runs automatically. Repo secrets needed: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ADMIN_BOOTSTRAP_EMAIL`. Config: `cloudflare.config.ts` (web Worker), `wrangler.d1.jsonc` (D1 commands), `workers/tryon-worker/wrangler.jsonc`.

The manual steps below are the long-form reference.

> Steps marked 💰 may create billable resources or need a paid plan. Steps marked 🔐 need your Cloudflare login. Nothing here has been executed yet.

## 0. Prerequisites
- Node 22+, a Cloudflare account, a GitHub repo.
- `npm install` then `npx wrangler login` 🔐

## 1. Verify the framework path locally
```bash
npx vinext check          # Cloudflare's Next.js → Workers compatibility scan
npx vinext init --platform=cloudflare   # only if check recommends it; review the generated cloudflare.config.ts
npm run typecheck && npm test && npm run build
npm run dev               # open http://localhost:5173
```
If `vinext init` generates its own config, keep binding names identical to `wrangler.jsonc`: `DB`, `MEDIA`, `PRIVATE_UPLOADS`, `TRYON_QUEUE`, `AI`, `RATE_LIMITER`.

Fallback: if vinext reports a blocking incompatibility, use the OpenNext adapter (`@opennextjs/cloudflare`). App code doesn't change; only build config does.

## 2. Create resources 🔐
```bash
npx wrangler d1 create styleai-db                 # copy database_id into wrangler.jsonc + workers/tryon-worker/wrangler.jsonc
npx wrangler r2 bucket create styleai-media
npx wrangler r2 bucket create styleai-private     # keep PRIVATE: do not enable public access
npx wrangler queues create styleai-tryon          # optional; free plan supported (24h retention)
npx wrangler queues create styleai-tryon-dlq
```

## 3. Migrate the database
```bash
npm run db:migrate:remote
# Do NOT run the demo seed on production. For a staging DB only:
# npx wrangler d1 execute styleai-db --remote --file seed/demo.sql
```

## 4. Secrets 🔐
```bash
openssl rand -hex 32 | npx wrangler secret put SESSION_SECRET
openssl rand -hex 32 | npx wrangler secret put IP_HASH_SALT
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put ADMIN_BOOTSTRAP_EMAIL
# later, when a try-on vendor is contracted:
npx wrangler secret put TRYON_API_URL
npx wrangler secret put TRYON_API_KEY
```
Set `vars` in `wrangler.jsonc` for production: `APP_ENV=production`, `APP_URL=https://<your-domain>`, `TURNSTILE_SITE_KEY=<site key>`.

## 5. Deploy 💰
```bash
npm run deploy                 # web app
npm run worker:tryon:deploy    # queue consumer + hourly retention cron
```
Then register with `ADMIN_BOOTSTRAP_EMAIL` to become admin. Remove that secret afterwards.

## 6. GitHub Actions
- `ci.yml` runs on every PR/push: lint, typecheck, tests, local migration check, build.
- `deploy.yml` is **manual** (`workflow_dispatch`) and uses the `production` environment. Add required reviewers so every deploy needs approval.
- Repository secrets: `CLOUDFLARE_API_TOKEN` (scoped: Workers Scripts Edit, D1 Edit, R2 Edit, Queues Edit, Account Settings Read) and `CLOUDFLARE_ACCOUNT_ID`.

## Connecting real products & photos (affiliate feed)
1. Join an affiliate programme that gives a **product feed** (CSV URL) — e.g. a network like Cuelinks / EarnKaro / Admitad, or a brand/retailer programme.
2. Admin → **Retailers** → add the retailer: allowed redirect domains (their shop host) and allowed **image domains** (their image CDN host from the feed).
3. Admin → **Product feeds** → add: retailer, feed URL, column mapping JSON (feed column names), refresh hours. Click **Run now** to test.
4. The hourly cron re-imports due feeds automatically. Real photos are shown through `/img` (cached at the edge). Hide demo products by setting them inactive.

## 7. Turn on real integrations
| Feature | Do this |
|---|---|
| Real catalogue | Join affiliate programmes (e.g. via an Indian affiliate network or brand programmes), export authorised feeds as CSV → Admin → Import runs. Upload licensed images to `styleai-media` under `catalog/…`. Then hide demo products (set inactive). |
| Real try-on | Pick a VTON vendor, sign a DPA, adapt `HttpTryOnProvider.run()` to their API, set `TRYON_PROVIDER=http` + secrets. |
| AI stylist notes | Set `STYLIST_PROVIDER=workers-ai` (uses the `AI` binding; billed beyond the free daily allocation). |

## 8. Observability
- `observability.enabled` is on for both Workers → Workers Logs in the dashboard.
- `npx wrangler tail styleai-web` for live logs.
- App-level errors are also written to `error_logs` (Admin → Error log).
