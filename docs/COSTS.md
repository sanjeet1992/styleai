# Costs & free-plan limitations

Checked December 2026 against Cloudflare's docs/pricing pages. Prices change — confirm at https://www.cloudflare.com/plans/developer-platform/ before deciding.

## Current setup: ₹0 — Workers Free plan, no card on file (deployed 13 Dec 2026)

| Piece | Free-plan choice |
|---|---|
| Private try-on photos | **Workers KV** (instead of R2, which needs a payment method). Native per-key expiry enforces retention. |
| Catalogue images | Static assets bundled with the Worker (`/demo/...`); R2 `MEDIA` stays optional |
| Password hashing | `PBKDF2_ITERATIONS=20000` to fit the 10 ms CPU budget; hashes auto-upgrade on login when you raise it |
| Queues, D1, Workers AI, cron, Turnstile | all on the free plan |

Free-plan limits to watch: Workers 100k requests/day; D1 daily row read/write caps (queries fail until midnight UTC once exceeded); KV ~1,000 writes/day (each try-on ≈ 2 writes + 2 deletes → roughly 250 try-ons/day). Nothing is billed — when a limit is hit, that operation fails until the daily reset.

When traffic grows: Workers Paid ($5/month) removes most caps; then set `PBKDF2_ITERATIONS=100000` and optionally move photos to R2 (bind `PRIVATE_UPLOADS`; code already supports both).

## The important one: CPU time
Workers **Free** allows **10 ms CPU per request** and 100k requests/day. Server-rendering Next.js pages and PBKDF2 password hashing (≈ tens of ms) will exceed 10 ms on some requests, which then fail.

➡️ **Recommendation: Workers Paid (USD 5/month minimum)** before real users. It raises CPU time (30 s default) and includes generous monthly allowances for Workers, D1, Queues. This is a 💰 decision for the owner.

## Service by service

| Service | Free plan | What StyleAI uses it for | Notes |
|---|---|---|---|
| Workers | 100k req/day, 10 ms CPU/req, 50 subrequests | web app + try-on worker | Paid plan recommended (above) |
| D1 | Daily row-read/write caps + 5 GB storage | all relational data | From 1 Sep 2026, Free-plan queries **fail** after daily limits until midnight UTC |
| R2 | 10 GB storage, monthly Class A/B op allowance, no egress fees | catalogue images + private photos | Photo retention keeps storage tiny |
| Queues | Included on Free since Feb 2026; 24 h message retention | try-on jobs | App works without it (inline fallback) |
| Workers AI | Small daily free allocation (neurons) | optional stylist notes | Off by default (`STYLIST_PROVIDER=rules`) |
| Turnstile | Free | bot protection | |
| Rate Limiting binding | Available | auth/AI/upload throttles | |
| Cron triggers | Included | retention sweep | |

## External (not Cloudflare)
| Item | Cost driver |
|---|---|
| Virtual try-on vendor | Usually per-image (commonly a few US cents to tens of cents per generation). Add a per-user daily cap before enabling. |
| Domain | Only if you buy a new one; a `neetpaths.com` subdomain is free. |
| Affiliate networks | Free to join; they take a share of commission. |

## Rough monthly picture (early stage, ~10k visitors)
- Workers Paid: **$5** (likely all usage within included amounts)
- R2 / D1 / Queues: **~$0** within included amounts
- Try-on vendor: **variable** — biggest cost; 1,000 try-ons × $0.05 ≈ $50

## Cost guards already built in
- Try-on is demo/mock until you configure a vendor.
- Rate limits on AI/upload endpoints.
- Photo auto-deletion keeps R2 small.
- Stylist uses rules by default (no AI spend).
