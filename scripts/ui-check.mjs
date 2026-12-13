#!/usr/bin/env node
// Real-browser check of the live site: CSS applied, no JS errors, hydration works (menu, forms, filters).
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL || "").replace(/\/$/, "");
const browser = await chromium.launch();
const results = [];
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  results.push(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${detail}`}`);
};

try {
for (const [label, viewport] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]]) {
  const ctx = await browser.newContext({ viewport });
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
