#!/usr/bin/env node
/**
 * Live smoke test against a deployed StyleAI. Creates a throwaway account, exercises every main flow,
 * then deletes the account (and its private photos). Usage: BASE_URL=https://... node scripts/smoke.mjs
 */
const BASE = (process.env.BASE_URL || "").replace(/\/$/, "");
if (!BASE) throw new Error("BASE_URL required");
let cookie = "";
const results = [];
let failed = 0;

async function call(method, path, { body, form, expect = 200, raw = false } = {}) {
  const headers = { origin: BASE };
  if (cookie) headers.cookie = cookie;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const t = Date.now();
  const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
  const ms = Date.now() - t;
  const sc = res.headers.get("set-cookie");
  if (sc && sc.startsWith("styleai_session=")) cookie = sc.split(";")[0];
  const text = raw ? "" : await res.text();
  const ok = Array.isArray(expect) ? expect.includes(res.status) : res.status === expect;
  if (!ok) failed++;
  results.push(`${ok ? "✅" : "❌"} ${method} ${path} → ${res.status} (${ms} ms)${ok ? "" : `  ${text.slice(0, 300)}`}`);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { res, text, json };
}

function check(name, cond, detail = "") {
  if (!cond) failed++;
  results.push(`${cond ? "✅" : "❌"} ${name}${cond ? "" : `  ${detail}`}`);
}

// Pages
for (const p of ["/", "/explore", "/men", "/women", "/unisex", "/products", "/brands", "/brands/veda-loom", "/try-on", "/try-on/live", "/stylist", "/outfit-builder", "/size-guide", "/login", "/register", "/about", "/contact", "/privacy", "/terms", "/affiliate-disclosure", "/edits/wedding-outfits-under-5000", "/edits/office-wear-for-men", "/robots.txt", "/sitemap.xml"]) {
  const { text, res } = await call("GET", p);
  if (p === "/") {
    check("home has hero + demo label", text.includes("fitting room") && text.includes("Demo"), text.slice(0, 200));
    check("security headers present", !!res.headers.get("content-security-policy") && res.headers.get("x-frame-options") === "DENY", JSON.stringify([...res.headers]));
  }
}
await call("GET", "/this-page-does-not-exist", { expect: 404 });
for (const p of ["/account", "/wishlist", "/admin", "/admin/users"]) {
  const r = await call("GET", p, { expect: [302, 303, 307, 308] });
  check(`${p} redirects guests to login`, (r.res.headers.get("location") || "").includes("/login?next="));
}

// Catalogue API
const list = await call("GET", "/api/products?gender=men&maxPrice=3000&sort=price_asc");
check("catalogue filter works", list.json?.items?.length > 0 && list.json.items.every((i) => i.price_paise <= 300000), list.text.slice(0, 200));
const slug = list.json?.items?.[0]?.slug;
const productId = list.json?.items?.[0]?.id;
const prod = await call("GET", `/api/products/${slug}`);
check("product detail has variants", prod.json?.product?.variants?.length > 0);
await call("GET", `/products/${slug}`);
await call("GET", "/api/products?sort=evil", { expect: 422 });

// Auth
const email = `smoke+${Date.now()}@example.com`;
await call("POST", "/api/auth/register", { body: { name: "Smoke Test", email, password: "Sm0ke-test-pass", acceptTerms: true }, expect: 201 });
check("session cookie set", cookie.startsWith("styleai_session="));
const me = await call("GET", "/api/auth/me");
check("me returns user", me.json?.user?.email === email.toLowerCase());
await call("POST", "/api/auth/logout");
await call("POST", "/api/auth/login", { body: { email, password: "wrong-pass-1" }, expect: 401 });
await call("POST", "/api/auth/login", { body: { email, password: "Sm0ke-test-pass" } });
await call("GET", "/account");

// Collections, measurements, size, stylist
await call("POST", "/api/wishlist", { body: { productId }, expect: 201 });
const wl = await call("GET", "/api/wishlist");
check("wishlist contains item", wl.json?.items?.some((i) => i.id === productId));
await call("PUT", "/api/account/measurements", { body: { chest_cm: 97, waist_cm: 83, shoulder_cm: 45, foot_length_cm: 26.5, fit_preference: "regular" } });
const size = await call("POST", "/api/size", { body: { productId } });
check("size recommendation returned", !!size.json?.status && Array.isArray(size.json?.limitations), size.text.slice(0, 200));
const sty = await call("POST", "/api/stylist", { body: { occasion: "office", gender: "men", budgetRupees: 15000 } });
check("stylist returns outfits", sty.json?.outfits?.length > 0, sty.text.slice(0, 200));
if (sty.json?.outfits?.[0]) {
  const o = sty.json.outfits[0];
  await call("POST", "/api/outfits", { body: { name: "Smoke outfit", source: "stylist", items: o.items.map((i) => ({ productId: i.productId, slot: i.slot })) }, expect: 201 });
}

// Try-on: upload tiny JPEG (magic bytes) → job → result → delete
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const f = new FormData();
f.set("photo", new Blob([jpeg], { type: "image/jpeg" }), "me.jpg");
f.set("consent", "true");
const up = await call("POST", "/api/uploads", { form: f, expect: 201 });
const tryonProduct = (await call("GET", "/api/products?category=shirts&pageSize=1")).json?.items?.[0]?.id ?? productId;
const job = await call("POST", "/api/tryon", { body: { photoId: up.json?.id, productId: tryonProduct }, expect: 202 });
let status = "";
for (let i = 0; i < 20 && job.json?.id; i++) {
  const s = await call("GET", `/api/tryon/${job.json.id}`);
  status = s.json?.job?.status;
  results.pop();
  if (status === "succeeded" || status === "failed") break;
  await new Promise((r) => setTimeout(r, 1500));
}
check(`try-on job finished (${status})`, status === "succeeded");
if (status === "succeeded") {
  const img = await call("GET", `/api/tryon/${job.json.id}/result`);
  check("result is labelled demo", img.text.includes("NOT AN AI-GENERATED IMAGE"));
  check("result is private", (img.res.headers.get("cache-control") || "").includes("private"));
}
if (job.json?.id) await call("DELETE", `/api/tryon/${job.json.id}`);

// Contact + newsletter + CSRF
await call("POST", "/api/contact", { body: { name: "Smoke", email: "smoke@example.com", topic: "bug", message: "Automated smoke test message." }, expect: 201 });
await call("POST", "/api/newsletter", { body: { email: `smoke+nl${Date.now()}@example.com` }, expect: 201 });
const csrf = await fetch(BASE + "/api/wishlist", { method: "POST", headers: { origin: "https://evil.example", cookie, "content-type": "application/json" }, body: JSON.stringify({ productId }) });
check("cross-site POST blocked", csrf.status === 403, String(csrf.status));

// Cleanup
await call("DELETE", "/api/account");
await call("GET", "/api/auth/me");
const after = await call("GET", "/api/auth/me");
check("account deleted, session gone", after.json?.user === null, after.text.slice(0, 100));

console.log(results.join("\n"));
console.log(`\n${failed === 0 ? "ALL CHECKS PASSED" : `${failed} CHECK(S) FAILED`}`);
process.exit(failed ? 1 : 0);
