import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as raw_catalog from "../src/server/handlers/catalog";
import * as raw_col from "../src/server/handlers/collections";
import * as raw_account from "../src/server/handlers/account";
import * as raw_ai from "../src/server/handlers/ai";
import * as raw_misc from "../src/server/handlers/misc";
import { isAllowedDestination } from "../src/server/affiliate";
import { makeCtx, makeEnv, req, safe, signUp } from "./support/env";

const catalog = safe(raw_catalog);
const col = safe(raw_col);
const account = safe(raw_account);
const ai = safe(raw_ai);
const misc = safe(raw_misc);

type List = { items: { id: number; gender: string; price_paise: number; brand_slug: string; category_slug: string; is_demo: number }[]; total: number };

describe("catalogue API", () => {
  const ctx = makeCtx(makeEnv());
  const get = async (qs: string) => (await (await catalog.products(req("GET", `/api/products?${qs}`), ctx, {})).json()) as List;

  it("lists active products with pagination", async () => {
    const r = await get("pageSize=10");
    assert.equal(r.items.length, 10);
    assert.equal(r.total, 43);
    assert.ok(r.items.every((p) => p.is_demo === 1));
  });

  it("filters by gender (men includes unisex), category, brand, size, colour, price", async () => {
    const men = await get("gender=men&pageSize=60");
    assert.ok(men.items.every((p) => p.gender === "men" || p.gender === "unisex"));
    const jeans = await get("category=jeans");
    assert.ok(jeans.total > 0 && jeans.items.every((p) => p.category_slug === "jeans"));
    const brand = await get("brand=veda-loom");
    assert.ok(brand.items.every((p) => p.brand_slug === "veda-loom"));
    assert.ok((await get("size=UK9")).items.every((p) => p.category_slug === "shoes"));
    assert.ok((await get("color=indigo")).total > 0);
    const cheap = await get("maxPrice=1500&sort=price_desc");
    assert.ok(cheap.items.every((p) => p.price_paise <= 150000));
    assert.ok(cheap.items[0]!.price_paise >= cheap.items.at(-1)!.price_paise);
  });

  it("search treats input as data (no SQL injection)", async () => {
    const r = await get(`q=${encodeURIComponent("' OR 1=1 --")}`);
    assert.equal(r.total, 0);
    const like = await get(`q=${encodeURIComponent("%")}`);
    assert.equal(like.total, 0);
    assert.ok((await get("q=linen")).total >= 2);
  });

  it("rejects invalid query params with 422", async () => {
    const res = await catalog.products(req("GET", "/api/products?sort=evil&page=-1"), ctx, {});
    assert.equal(res.status, 422);
  });

  it("returns product detail with variants and 404 for unknown", async () => {
    const list = await get("pageSize=1");
    const slugRow = await ctx.env.DB.prepare("SELECT slug FROM products WHERE id = ?").bind(list.items[0]!.id).first<{ slug: string }>();
    const res = await catalog.product(req("GET", "/x"), ctx, { slug: slugRow!.slug });
    const { product } = (await res.json()) as { product: { variants: unknown[]; links: unknown[] } };
    assert.ok(product.variants.length > 0);
    assert.equal(product.links.length, 0, "demo data must not contain affiliate links");
    assert.equal((await catalog.product(req("GET", "/x"), ctx, { slug: "nope" })).status, 404);
  });
});

describe("wishlist & outfits", () => {
  it("requires login, then adds/removes idempotently", async () => {
    const ctx = makeCtx(makeEnv());
    assert.equal((await col.getWishlist(req("GET", "/x"), ctx, {})).status, 401);
    const { cookie } = await signUp(ctx);
    assert.equal((await col.addWishlist(req("POST", "/x", { cookie, body: { productId: 3 } }), ctx, {})).status, 201);
    assert.equal((await col.addWishlist(req("POST", "/x", { cookie, body: { productId: 3 } }), ctx, {})).status, 201);
    assert.equal((await col.addWishlist(req("POST", "/x", { cookie, body: { productId: 9999 } }), ctx, {})).status, 404);
    let items = ((await (await col.getWishlist(req("GET", "/x", { cookie }), ctx, {})).json()) as { items: unknown[] }).items;
    assert.equal(items.length, 1);
    await col.removeWishlist(req("DELETE", "/x", { cookie }), ctx, { productId: "3" });
    items = ((await (await col.getWishlist(req("GET", "/x", { cookie }), ctx, {})).json()) as { items: unknown[] }).items;
    assert.equal(items.length, 0);
  });

  it("saves outfits, validates slots, and isolates users", async () => {
    const ctx = makeCtx(makeEnv());
    const a = await signUp(ctx, "a@x.com");
    const b = await signUp(ctx, "b@x.com");
    const dup = await col.createOutfit(req("POST", "/x", { cookie: a.cookie, body: { name: "x", items: [{ productId: 1, slot: "top" }, { productId: 2, slot: "top" }] } }), ctx, {});
    assert.equal(dup.status, 422);
    const ok = await col.createOutfit(req("POST", "/x", { cookie: a.cookie, body: { name: "Office", items: [{ productId: 4, slot: "top" }, { productId: 12, slot: "bottom" }] } }), ctx, {});
    assert.equal(ok.status, 201);
    const { id } = (await ok.json()) as { id: number };
    assert.equal((await col.deleteOutfit(req("DELETE", "/x", { cookie: b.cookie }), ctx, { id: String(id) })).status, 404, "other user cannot delete");
    assert.equal((await col.deleteOutfit(req("DELETE", "/x", { cookie: a.cookie }), ctx, { id: String(id) })).status, 200);
  });
});

describe("profile & measurements", () => {
  it("validates ranges and persists", async () => {
    const ctx = makeCtx(makeEnv());
    const { cookie } = await signUp(ctx);
    const bad = await account.updateMeasurements(req("PUT", "/x", { cookie, body: { chest_cm: 999 } }), ctx, {});
    assert.equal(bad.status, 422);
    const ok = await account.updateMeasurements(req("PUT", "/x", { cookie, body: { chest_cm: "97", waist_cm: 83, fit_preference: "slim" } }), ctx, {});
    assert.equal(ok.status, 200);
    const prof = await account.updateProfile(req("PUT", "/x", { cookie, body: { display_name: "A", favorite_colors: ["Black"], gender_pref: "men", budget_max_rupees: 5000 } }), ctx, {});
    assert.equal(prof.status, 200);
    const acc = (await (await account.getAccount(req("GET", "/x", { cookie }), ctx, {})).json()) as { measurements: { chest_cm: number }; preferences: { favorite_colors: string[]; budget_max_rupees: number } };
    assert.equal(acc.measurements.chest_cm, 97);
    assert.deepEqual(acc.preferences.favorite_colors, ["Black"]);
    assert.equal(acc.preferences.budget_max_rupees, 5000);
  });
});

describe("size & stylist API", () => {
  it("uses saved measurements and returns explanation + limitations", async () => {
    const ctx = makeCtx(makeEnv());
    const { cookie } = await signUp(ctx);
    await account.updateMeasurements(req("PUT", "/x", { cookie, body: { chest_cm: 97, waist_cm: 83, shoulder_cm: 45 } }), ctx, {});
    const res = await ai.size(req("POST", "/x", { cookie, body: { productId: 1 } }), ctx, {});
    const r = (await res.json()) as { size: string; usedSavedMeasurements: boolean; limitations: string[]; chartIsDemo: boolean };
    assert.equal(r.size, "M");
    assert.equal(r.usedSavedMeasurements, true);
    assert.equal(r.chartIsDemo, true);
    assert.ok(r.limitations.length > 0);
  });

  it("stylist returns catalogue-backed outfits and flags demo/no-AI honestly", async () => {
    const ctx = makeCtx(makeEnv());
    const res = await ai.stylist(req("POST", "/x", { body: { occasion: "office", gender: "men", budgetRupees: 15000, style: "classic" } }), ctx, {});
    const r = (await res.json()) as { outfits: { items: { productId: number }[]; note: string; total_paise: number }[]; engine: { aiConnected: boolean }; demo: boolean };
    assert.ok(r.outfits.length > 0);
    assert.equal(r.engine.aiConnected, false);
    assert.equal(r.demo, true);
    for (const o of r.outfits) {
      assert.ok(o.total_paise <= 1_500_000);
      for (const it of o.items) assert.ok(await ctx.env.DB.prepare("SELECT 1 FROM products WHERE id = ?").bind(it.productId).first());
    }
  });
});

describe("affiliate redirects", () => {
  it("only allows https hosts on the retailer allow-list", () => {
    assert.equal(isAllowedDestination("https://shop.example.com/p/1?aff=x", "example.com"), true);
    assert.equal(isAllowedDestination("https://example.com.evil.io/", "example.com"), false);
    assert.equal(isAllowedDestination("http://example.com/", "example.com"), false);
    assert.equal(isAllowedDestination("javascript:alert(1)", "example.com"), false);
  });

  it("logs the click and 302s; unknown/blocked links 404/409", async () => {
    const env = makeEnv();
    const ctx = makeCtx(env);
    await env.DB.prepare("INSERT INTO affiliate_links (id, product_id, retailer_id, url) VALUES (1, 1, 1, 'https://shop.example.com/p/1')").run();
    const res = await misc.go(req("GET", "/go/1"), ctx, { linkId: "1" });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://shop.example.com/p/1");
    const click = await env.DB.prepare("SELECT ip_hash, product_id FROM affiliate_clicks").first<{ ip_hash: string; product_id: number }>();
    assert.equal(click!.product_id, 1);
    assert.ok(click!.ip_hash && !click!.ip_hash.includes("."), "raw IP is never stored");
    assert.equal((await misc.go(req("GET", "/go/77"), ctx, { linkId: "77" })).status, 404);
    await env.DB.prepare("INSERT INTO affiliate_links (id, product_id, retailer_id, url) VALUES (2, 2, 1, 'https://evil.io/x')").run();
    assert.equal((await misc.go(req("GET", "/go/2"), ctx, { linkId: "2" })).status, 409);
  });
});

describe("contact & newsletter", () => {
  it("validates and stores", async () => {
    const ctx = makeCtx(makeEnv());
    assert.equal((await misc.contact(req("POST", "/x", { body: { name: "A", email: "bad", topic: "general", message: "hi" } }), ctx, {})).status, 422);
    assert.equal((await misc.contact(req("POST", "/x", { body: { name: "A", email: "a@b.co", topic: "general", message: "Hello there team" } }), ctx, {})).status, 201);
    assert.equal((await misc.newsletter(req("POST", "/x", { body: { email: "a@b.co" } }), ctx, {})).status, 201);
    assert.equal((await misc.newsletter(req("POST", "/x", { body: { email: "A@b.co" } }), ctx, {})).status, 201);
  });
});
