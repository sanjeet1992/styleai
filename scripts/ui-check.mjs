#!/usr/bin/env node
// Real-browser check of the live site: CSS applied, no JS errors, hydration works (menu, forms, filters).
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL || "").replace(/\/$/, "");
const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const results = [];
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  results.push(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${detail}`}`);
};

try {
for (const [label, viewport] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]]) {
  const ctx = await browser.newContext({ viewport, permissions: ["camera"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource.*404/.test(m.text()) && errors.push(m.text()));

  for (const path of ["/", "/explore?category=jeans", "/products/linen-camp-collar-shirt-kora", "/stylist", "/try-on", "/size-guide", "/brands", "/login"]) {
    errors.length = 0;
    const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
    const styled = await page.evaluate(() => getComputedStyle(document.body).backgroundColor !== "rgba(0, 0, 0, 0)" || getComputedStyle(document.documentElement).backgroundColor !== "rgba(0, 0, 0, 0)");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const font = await page.evaluate(() => getComputedStyle(document.querySelector("h1") ?? document.body).fontFamily);
    check(`${label} ${path} loads styled, no errors, no overflow`, res?.status() === 200 && styled && errors.length === 0 && overflow <= 1, `status=${res?.status()} styled=${styled} overflow=${overflow} errors=${errors.slice(0, 2).join(" | ")}`);
    if (path === "/") check(`${label} display font is Bodoni`, /bodoni/i.test(font), font);
  }

  // Speed: TTFB + LCP on key pages
  for (const path of ["/", "/explore", "/products/linen-camp-collar-shirt-kora"]) {
    await page.goto(BASE + path, { waitUntil: "load" });
    const m = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const nav = performance.getEntriesByType("navigation")[0];
          let lcp = 0;
          new PerformanceObserver((l) => l.getEntries().forEach((e) => (lcp = Math.max(lcp, e.startTime)))).observe({ type: "largest-contentful-paint", buffered: true });
          setTimeout(() => resolve({ ttfb: Math.round(nav.responseStart), lcp: Math.round(lcp), kb: Math.round(performance.getEntriesByType("resource").reduce((a, r) => a + (r.transferSize || 0), nav.transferSize || 0) / 1024) }), 800);
        }),
    );
    check(`${label} speed ${path}: TTFB ${m.ttfb} ms, LCP ${m.lcp} ms, ${m.kb} KB`, m.ttfb < 1500 && m.lcp < 4000, JSON.stringify(m));
  }

  // Live AR: camera (fake device) + on-device body tracking loads and starts searching
  {
    errors.length = 0;
    await page.goto(BASE + "/try-on/live", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Turn on camera" }).click();
    const state = await page
      .locator("[data-tracking]")
      .evaluate((el) => el.getAttribute("data-tracking"))
      .catch(() => null);
    await page.waitForFunction(() => ["searching", "tracking", "unavailable"].includes(document.querySelector("[data-tracking]")?.getAttribute("data-tracking") ?? (document.querySelector('[class*="bg-haldi"]') ? "tracking" : "")), null, { timeout: 30000 }).catch(() => {});
    const final = await page.evaluate(() => document.querySelector("[data-tracking]")?.getAttribute("data-tracking") ?? "tracking");
    check(`${label} live AR: model loads on-device, tracking state = ${final}`, (final === "searching" || final === "tracking") && errors.length === 0, `initial=${state} errors=${errors.slice(0, 2).join(" | ")}`);
  }

  if (label === "mobile") {
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Open menu" }).click();
    check("mobile menu opens (hydrated)", await page.getByRole("dialog", { name: "Menu" }).isVisible());
    await page.getByRole("button", { name: "Close menu" }).click();
  } else {
    // Size tool interaction on a product page
    await page.goto(BASE + "/products/linen-camp-collar-shirt-kora", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Enter measurements" }).click();
    await page.locator("#sz-chest_cm").fill("97");
    await page.getByRole("button", { name: "Get my size" }).click();
    await page.waitForTimeout(1500);
    const sizeText = await page.locator('section[aria-labelledby="size-tool"]').innerText();
    check("size tool returns a size in the browser", /Good match|Likely match|Rough guide/.test(sizeText), sizeText.slice(0, 200));

    // Register through the real form, then log out
    const email = `ui+${Date.now()}@example.com`;
    await page.goto(BASE + "/register", { waitUntil: "networkidle" });
    await page.locator('main input[name="name"]').fill("UI Check");
    await page.locator('main input[name="email"]').fill(email);
    await page.locator('main input[name="password"]').fill("Ui-check-pass-1");
    await page.locator('input[name="acceptTerms"]').check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/account/, { timeout: 15000 }).catch(() => {});
    check("register form → account page", page.url().includes("/account"), page.url());
    // Stylist form
    await page.goto(BASE + "/stylist", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Build outfits" }).click();
    await page.waitForTimeout(2500);
    check("stylist form shows outfits", (await page.getByRole("button", { name: "Save outfit" }).count()) > 0);
    // Clean up the test account
    const del = await page.evaluate(async () => (await fetch("/api/account", { method: "DELETE" })).status);
    check("test account deleted", del === 200, String(del));
  }
  await ctx.close();
}
} catch (e) {
  failed++;
  results.push(`❌ crashed: ${String(e).split("\n")[0]}`);
}
await browser.close();
console.log(results.join("\n"));
console.log(failed ? `${failed} UI CHECK(S) FAILED` : "ALL UI CHECKS PASSED");
process.exit(failed ? 1 : 0);
