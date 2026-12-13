import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runFeed, runDueFeeds } from "../src/server/feeds";
import { inferCategory, inferGender } from "../src/server/importer";
import * as rawMisc from "../src/server/handlers/misc";
import * as rawCatalog from "../src/server/handlers/catalog";
import { makeCtx, makeEnv, req, safe } from "./support/env";

const misc = safe(rawMisc);
const catalog = safe(rawCatalog);

const FEED = [
  "product_name,brand,category,sale_price,mrp,colour,size,image_url,deeplink,stock",
  'Women Floral Printed Kurta,Biba,Kurtas,"1,299",2499,Pink|Blue,S|M|L,https://img.retailer-cdn.example/p/1.jpg,https://shop.example.com/p/1?aff=1,In Stock',
  "Men Slim Fit Shirt,Brand New Label,Shirts,999,,White,M,https://img.retailer-cdn.example/p/2.jpg,https://shop.example.com/p/2?aff=1,out of stock",
  "Mystery Object,Biba,Unknown,500,,,,,,",
  "Men Running Shoes,Puma,Sports Shoes,2999,,Black,UK9,https://evil.example/x.jpg,https://shop.example.com/p/3,",
].join("\n");

async function setup() {
  const env = makeEnv();
  const ctx = makeCtx(env);
  await env.DB.prepare("INSERT INTO retailers (slug, name, allowed_domains, image_domains, is_active) VALUES ('shop', 'Shop', 'example.com', 'retailer-cdn.example', 1)").run();
  const rid = (await env.DB.prepare("SELECT id FROM retailers WHERE slug = 'shop'").first<{ id: number }>())!.id;
  await env.DB.prepare("INSERT INTO feed_sources (name, retailer_id, url, mapping) VALUES ('Test feed', ?, 'https://feeds.example/f.csv', ?)")
    .bind(rid, JSON.stringify({ name: "product_name", price_inr: "sale_price", original_price_inr: "mrp", colors: "colour", sizes: "size", image_src: "image_url", affiliate_url: "deeplink", availability: "stock" }))
    .run();
  return { env, ctx };
}

describe("authorised feed import", () => {
  it("infers categories and gender from feed text", () => {
    assert.equal(inferCategory("Kurtas", "Floral kurta"), "ethnic-wear");
    assert.equal(inferCategory("Sports Shoes"), "shoes");
    assert.equal(inferCategory("Shirts"), "shirts");
    assert.equal(inferGender("Women Floral Printed Kurta"), "women");
    assert.equal(inferGender("Men Slim Fit Shirt"), "men");
  });

  it("imports real products with feed photos, links, stock; rejects bad rows; logs the run", async () => {
    const { env, ctx } = await setup();
    const fetcher = (async () => new Response(FEED, { headers: { "content-type": "text/csv" } })) as typeof fetch;
    const r = await runFeed(ctx, 1, fetcher);
    assert.equal(r.total, 4);
    assert.equal(r.ok, 2, JSON.stringify(r.errors));
    assert.equal(r.failed, 2);
    const kurta = await env.DB.prepare(
      "SELECT p.price_paise, p.original_price_paise, p.availability, p.is_demo, p.data_source, b.slug AS brand, c.slug AS cat, p.gender FROM products p JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id WHERE p.name = 'Women Floral Printed Kurta'",
    ).first<Record<string, unknown>>();
    assert.deepEqual({ ...kurta }, { price_paise: 129900, original_price_paise: 249900, availability: "in_stock", is_demo: 0, data_source: "feed", brand: "biba", cat: "ethnic-wear", gender: "women" });
    const img = await env.DB.prepare("SELECT src, license FROM product_images WHERE src LIKE 'https://img.retailer-cdn.example/%' ORDER BY src LIMIT 1").first<{ src: string; license: string }>();
    assert.equal(img!.license, "feed-authorized");
    assert.ok(await env.DB.prepare("SELECT 1 FROM brands WHERE slug = 'brand-new-label' AND is_demo = 0").first(), "unknown feed brand added to directory");
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM affiliate_links").first<{ n: number }>())!.n, 2);
    const feed = await env.DB.prepare("SELECT last_status FROM feed_sources WHERE id = 1").first<{ last_status: string }>();
    assert.match(feed!.last_status, /ok 2\/4/);
    // re-run is an update, not a duplicate
    await runFeed(ctx, 1, fetcher);
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM products WHERE is_demo = 0").first<{ n: number }>())!.n, 2);
  });

  it("runs only due feeds and records fetch failures", async () => {
    const { env, ctx } = await setup();
    const failing = (async () => new Response("nope", { status: 500 })) as typeof fetch;
    assert.equal(await runDueFeeds(ctx, failing), 1);
    assert.match((await env.DB.prepare("SELECT last_status FROM feed_sources WHERE id = 1").first<{ last_status: string }>())!.last_status, /HTTP 500/);
    assert.equal(await runDueFeeds(ctx, failing), null, "not due again until every_hours passes");
  });

  it("image proxy refuses hosts that are not on a retailer allow-list", async () => {
    const { ctx } = await setup();
    const res = await misc.imageProxy(req("GET", "/img?u=https://evil.example/a.jpg"), ctx, {});
    assert.equal(res.status, 404);
    const res2 = await misc.imageProxy(req("GET", "/img?u=http://img.retailer-cdn.example/a.jpg"), ctx, {});
    assert.equal(res2.status, 404, "https only");
  });
});

describe("brand directory", () => {
  it("lists real Indian brands without inventing products", async () => {
    const ctx = makeCtx(makeEnv());
    const { brands } = (await (await catalog.brands(req("GET", "/api/brands"), ctx, {})).json()) as { brands: { slug: string; is_demo: number; product_count: number; segment: string | null }[] };
    const real = brands.filter((b) => b.is_demo === 0);
    assert.ok(real.length >= 60);
    for (const s of ["fabindia", "biba", "manyavar", "raymond", "allen-solly", "snitch", "bata", "h-and-m", "levis"]) assert.ok(real.some((b) => b.slug === s), s);
    assert.ok(real.every((b) => b.product_count === 0 && b.segment));
  });
});
