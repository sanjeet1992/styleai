# Architecture

```
Browser ──HTTPS──▶ Cloudflare edge
                    │
                    ├─ Worker: styleai-web (Next.js App Router via vinext)
                    │    ├─ pages (SSR)         ──▶ D1  styleai-db
                    │    ├─ /api/* handlers     ──▶ R2  styleai-media    (catalogue images, served via /media/*)
                    │    ├─ /go/:id redirects   ──▶ R2  styleai-private  (user photos + results, never public)
                    │    ├─ Turnstile verify    ──▶ Queue styleai-tryon  (producer)
                    │    └─ Rate Limiting binding, Workers AI (optional)
                    │
                    └─ Worker: styleai-tryon-worker
                         ├─ queue consumer → TryOnProvider (mock | http vendor) → R2 private
                         └─ cron (hourly) → delete expired photos/results/sessions
```

## Key decisions

| Decision | Why |
|---|---|
| **Next.js App Router on vinext** | Cloudflare now recommends vinext as the default way to run Next.js on Workers (OpenNext is for maintaining existing apps). Code stays standard Next.js, so switching to OpenNext later is possible. |
| **D1 only (no second DB)** | Relational data with FKs and constraints fits SQLite. One DB = lower cost and ops. |
| **Raw SQL, no ORM** | Fewer dependencies, full control of parameterised queries, easy to read. |
| **Business logic outside the framework** (`src/server`) | Tested in plain Node with a SQLite-backed D1 double; framework upgrades don't touch logic. |
| **Sessions in D1, token hash only** | Instant revoke (logout, disable user), no JWT key management. A DB leak doesn't leak usable tokens. |
| **PBKDF2-SHA256 100k** | Web Crypto native on Workers (bcrypt/argon2 need WASM). 100k is the Workers maximum. |
| **Separate try-on Worker** | Queue consumer + cron isolated from the web app; retries + dead-letter queue. Falls back to inline processing when no queue is bound. |
| **Provider abstractions** | `TryOnProvider` (mock / http) and `StylistNarrator` (rules / Workers AI). Swap vendors by config, not rewrites. |
| **Stylist = rules pick items, AI writes words** | Guarantees outfits only contain real catalogue products within budget. LLMs can't hallucinate products. |
| **Affiliate redirects via allow-list** | `/go/:id` only redirects to hosts in the retailer's `allowed_domains` → no open redirect. |
| **Filters as GET forms** | Work without JS, shareable/SEO URLs, fewer client bundles. |

## Simple Hinglish mein

- **vinext kyun?** Cloudflare ab Next.js apps ke liye officially vinext recommend karta hai. Hamara code normal Next.js hi hai, isliye kal agar OpenNext ya koi aur adapter chahiye ho toh migrate karna aasaan rahega.
- **D1 kyun, Postgres kyun nahi?** MVP ke liye D1 kaafi hai aur Cloudflare ke andar hi hai. Alag database ka bill aur maintenance dono bachte hain.
- **Try-on ka asli AI abhi kyun nahi?** Photorealistic try-on ke liye specialised vendor chahiye, aur unka contract/API key aapko lena hoga. Tab tak demo mode chalega jo saaf likhta hai "NOT AN AI-GENERATED IMAGE". Fake AI dikhana galat hota.
- **Stylist mein AI kya karta hai?** Kapde ka selection rule engine karta hai, sirf asli catalogue se aur budget ke andar. AI (Workers AI) sirf explanation likhta hai. Isse AI koi aisa product suggest nahi kar sakta jo exist hi nahi karta.
- **Photos safe kaise hain?** Photos private R2 bucket mein jaati hain. Sirf owner dekh sakta hai, admin bhi nahi. Default 24 ghante mein auto-delete hoti hain, aur user kabhi bhi delete kar sakta hai.

## Data model

See `migrations/0001_init.sql`. Main groups:

- **Identity**: `users`, `sessions`, `admin_users`, `user_profiles`, `user_preferences`, `user_measurements`
- **Catalogue**: `brands`, `categories` (with outfit `slot`), `retailers` (with `allowed_domains`), `products`, `product_images` (with `license`), `product_variants`, `size_charts` (`chart_json`), `affiliate_links`
- **Collections**: `wishlists`, `wishlist_items`, `outfits`, `outfit_items`
- **Try-on (private)**: `user_photos`, `tryon_jobs`, `tryon_results` (all with expiry)
- **Ops**: `affiliate_clicks`, `audit_logs`, `error_logs`, `import_runs`, `content_blocks`, `contact_messages`, `newsletter_subscribers`

User-owned rows `ON DELETE CASCADE`; analytics rows `ON DELETE SET NULL` so reporting survives account deletion without personal links.

## Future AR camera try-on

`src/lib/ar/body-tracker.ts` defines `BodyTracker` (landmarks from video). Plug in an on-device pose model (MediaPipe Pose Landmarker / TF.js MoveNet) and a WebGL garment-warp renderer. Keep inference on-device: live video never leaves the phone.
