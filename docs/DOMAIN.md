# Connecting a custom domain

**Live:** https://minalstyleai.neetpaths.com (attached automatically by the deploy workflow — input `domain`, script `scripts/cf-domain.mjs`; token needs Zone Read + DNS Edit + Workers Scripts Edit).

> Buying a domain costs money — needs your approval. You already run `neetpaths.com`; a subdomain like `style.neetpaths.com` costs nothing extra if that zone is on Cloudflare.

## Option A — subdomain of an existing Cloudflare zone (no extra cost)
1. Cloudflare dashboard → Workers & Pages → `styleai-web` → Settings → Domains & Routes → **Add custom domain** → `style.neetpaths.com`.
2. Cloudflare creates DNS + certificate automatically (a few minutes).
3. Update `APP_URL` in `wrangler.jsonc` vars (both workers) to `https://style.neetpaths.com` and redeploy.
4. Turnstile → your widget → add the hostname.

## Option B — new domain (e.g. `styleai.in`) 💰
1. Buy through Cloudflare Registrar (at-cost) or any registrar.
2. If bought elsewhere: add the site to Cloudflare (Free plan is fine) and change nameservers at the registrar to the two Cloudflare gives you. Wait for "Active".
3. Repeat Option A steps 1–4 with the apex (`styleai.in`) and add `www.styleai.in` as a second custom domain, or a redirect rule `www → apex`.

## After the domain is live
- SSL/TLS → Edge Certificates: **Always Use HTTPS** on, minimum TLS 1.2, HSTS already sent by the app.
- Security → WAF: enable managed rules; Bot Fight Mode on.
- Submit `https://<domain>/sitemap.xml` in Google Search Console.
- Set `APP_ENV=production` so `robots.txt` allows indexing (non-production is `Disallow: /`).
