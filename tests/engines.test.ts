import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseChart, recommendSize, scoreDimension } from "../src/lib/size-engine";
import { composeOutfits, type StylistCandidate } from "../src/lib/stylist-engine";
import { CHARTS } from "../scripts/seed-data";
import { parseCsv, csvToObjects } from "../src/lib/csv";
import { discountPercent, formatPaise, slugify } from "../src/lib/format";

const menTop = CHARTS.menTop as never;

describe("size engine", () => {
  it("recommends M for a 97cm chest, regular fit", () => {
    const r = recommendSize(menTop, { chest_cm: 97, waist_cm: 83, shoulder_cm: 45 }, "top");
    assert.equal(r.status, "ok");
    assert.equal(r.size, "M");
    assert.equal(r.confidence, "high");
    assert.ok(r.explanation.some((e) => e.includes("within the M range")));
    assert.ok(r.limitations.some((l) => l.includes("not on your photo")));
  });

  it("slim preference near a boundary leans smaller, relaxed leans larger", () => {
    const slim = recommendSize(menTop, { chest_cm: 99.5 }, "top", "slim");
    const relaxed = recommendSize(menTop, { chest_cm: 99.5 }, "top", "relaxed");
    assert.equal(slim.size, "M");
    assert.equal(relaxed.size, "L");
  });

  it("oversized garments do not size up", () => {
    const r = recommendSize(menTop, { chest_cm: 99 }, "top", "regular", "oversized");
    assert.equal(r.size, "M");
    assert.ok(r.explanation.some((e) => e.includes("oversized")));
  });

  it("asks for data when the relevant measurement is missing", () => {
    const r = recommendSize(CHARTS.shoes as never, { chest_cm: 100 }, "footwear");
    assert.equal(r.status, "insufficient_data");
    assert.equal(r.size, null);
  });

  it("uses foot length for shoes", () => {
    assert.equal(recommendSize(CHARTS.shoes as never, { foot_length_cm: 26.6 }, "footwear").size, "UK9");
  });

  it("reports out of range instead of guessing", () => {
    const r = recommendSize(menTop, { chest_cm: 160 }, "top");
    assert.equal(r.status, "out_of_range");
    assert.equal(r.size, null);
  });

  it("handles missing charts", () => {
    assert.equal(recommendSize(null, { chest_cm: 90 }, "top").status, "no_chart");
  });

  it("downgrades confidence when secondary measurements are missing", () => {
    const r = recommendSize(CHARTS.bottoms as never, { waist_cm: 81 }, "bottom");
    assert.equal(r.size, "32");
    assert.notEqual(r.confidence, "high");
  });

  it("scoreDimension is highest at the centre", () => {
    assert.ok(scoreDimension(95, [90, 100]) > scoreDimension(91, [90, 100]));
    assert.ok(scoreDimension(105, [90, 100]) < 0.4);
  });

  it("parseChart rejects malformed charts", () => {
    assert.equal(parseChart("not json"), null);
    assert.equal(parseChart('[{"size":"M","chest":[100,90]}]'), null);
    assert.equal(parseChart('{"size":"M"}'), null);
    assert.deepEqual(parseChart('[{"size":"M","chest":[90,100]}]'), [{ size: "M", chest: [90, 100] }]);
  });
});

const c = (id: number, slot: StylistCandidate["slot"], price: number, extra: Partial<StylistCandidate> = {}): StylistCandidate => ({
  id,
  name: `Item ${id}`,
  slot,
  gender: "men",
  brand_name: "B",
  brand_slug: "b",
  price_paise: price * 100,
  colors: "Black",
  style_tags: "classic",
  occasion_tags: "office",
  ...extra,
});

describe("stylist engine", () => {
  const pool = [c(1, "top", 1000), c(2, "top", 3000, { occasion_tags: "party" }), c(3, "bottom", 2000), c(4, "bottom", 1500), c(5, "footwear", 2500), c(6, "footwear", 4000), c(7, "outerwear", 5000)];

  it("builds complete outfits within budget from real candidates only", () => {
    const outfits = composeOutfits(pool, { occasion: "office", gender: "men", budgetRupees: 7000, colors: [], brands: [] });
    assert.ok(outfits.length > 0);
    const ids = new Set(pool.map((p) => p.id));
    for (const o of outfits) {
      assert.ok(o.total_paise <= 700000);
      assert.ok(o.items.every((i) => ids.has(i.productId)));
      const slots = o.items.map((i) => i.slot);
      assert.ok(slots.includes("top") && slots.includes("bottom") && slots.includes("footwear"));
    }
  });

  it("prefers occasion-matching items", () => {
    const [best] = composeOutfits(pool, { occasion: "office", gender: "men", budgetRupees: 20000, colors: [], brands: [] });
    assert.ok(best!.items.some((i) => i.productId === 1));
  });

  it("returns nothing when the budget is too small", () => {
    assert.equal(composeOutfits(pool, { occasion: "office", gender: "men", budgetRupees: 1000, colors: [], brands: [] }).length, 0);
  });

  it("excludes items without a known price", () => {
    const outfits = composeOutfits([...pool, c(99, "top", 1, { price_paise: null })], { occasion: "office", gender: "men", budgetRupees: 20000, colors: [], brands: [] });
    assert.ok(outfits.every((o) => o.items.every((i) => i.productId !== 99)));
  });
});

describe("utilities", () => {
  it("parses quoted CSV", () => {
    assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\r\n'), [["a", "b"], ["x, y", 'say "hi"']]);
    assert.deepEqual(csvToObjects("Name,Price\nTee,999"), [{ name: "Tee", price: "999" }]);
  });
  it("formats INR and discounts", () => {
    assert.equal(formatPaise(129900), "₹1,299");
    assert.equal(discountPercent(1500, 2000), 25);
    assert.equal(discountPercent(2000, 1500), null);
    assert.equal(slugify("  Linen Shirt — Kora! "), "linen-shirt-kora");
  });
});
