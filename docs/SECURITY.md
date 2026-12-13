# Security & privacy

## Controls in place (all covered by tests unless noted)

| Threat | Control |
|---|---|
| Password theft | PBKDF2-SHA256, 100k iterations, 16-byte salt, constant-time compare; dummy hash on unknown email to equalise timing |
| Session theft | 256-bit random token; only SHA-256 stored in D1; HttpOnly, SameSite=Lax, Secure in prod; 30-day expiry; server-side logout; sessions killed when a user is disabled |
| CSRF | SameSite cookie + Origin/Referer same-origin check on every mutation |
| SQL injection | Parameterised queries everywhere; LIKE wildcards escaped; admin columns from a server-side whitelist; strict schemas reject unknown keys |
| XSS | React escaping; JSON-LD `<` escaped; strict CSP; uploads sniffed by magic bytes (SVG/HTML uploads refused); results served with `sandbox` CSP + `nosniff` |
| Clickjacking | `frame-ancestors 'none'`, `X-Frame-Options: DENY` |
| Open redirect | `/go/:id` only to https hosts in the retailer's `allowed_domains`; also enforced on admin create/update and CSV import |
| Broken access control | Ownership checks on every user resource (photos, jobs, results, outfits, wishlist); admin routes need role; non-staff get 404 on `/admin`; editors can't touch retailers, links, users or delete |
| Bots / brute force | Turnstile on register, login, contact (enforced when secret set); Workers Rate Limiting binding on auth, AI, upload, contact, newsletter |
| Info leakage | Generic 500s; no stack traces to clients; password hashes never selected in admin lists |
| Secrets | Only via `wrangler secret put` / GitHub encrypted secrets; `.dev.vars` git-ignored |
| Audit | `audit_logs` for registrations, uploads, deletions, admin create/update/delete/role/import (IP hashed) |

## Photo privacy (DPDP Act, 2023 aligned — review with counsel)

- Explicit per-upload consent; upload refused without it.
- Stored in a **private** R2 bucket under `users/<id>/…`; keys never sent to the browser.
- Results served only to the owner, `cache-control: private, no-store`.
- Admins see job metadata only, never images.
- Retention: user-selectable 1 h – 7 days (default 24 h); hourly cron purges expired files and rows.
- User can delete a single try-on, all photos, or the whole account (R2 first, then DB cascade).
- Camera try-on uploads a single snapshot only after consent; live video never leaves the device.
- No body measurement is ever inferred from images.

## Before launch

- [ ] Set `SESSION_SECRET`, `IP_HASH_SALT`, `TURNSTILE_SECRET_KEY` + `TURNSTILE_SITE_KEY`
- [ ] Confirm `PRIVATE_UPLOADS` bucket has **no** public access / r2.dev URL
- [ ] Add a Rate Limiting binding (or WAF rate-limit rule) in production
- [ ] Sign a DPA with the try-on vendor (no training on user photos, deletion SLA)
- [ ] Legal review of Privacy Policy and Terms (drafts provided)
- [ ] Enable Cloudflare WAF managed rules and Bot Fight Mode on the zone
- [ ] Optionally tighten CSP with nonces once the vinext build is confirmed
