// Serves sandbox/out and screenshots pages at phone/tablet/desktop widths; reports horizontal overflow & broken images.
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, extname } from "node:path";
import { chromium } from "playwright";

const OUT = new URL("./out/", import.meta.url).pathname;
const SHOTS = join(OUT, "shots");
mkdirSync(SHOTS, { recursive: true });
const types = { ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer((req, res) => {
  const p = join(OUT, decodeURIComponent(req.url.split("?")[0]));
  if (existsSync(p) && !p.endsWith("/")) {
    res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" });
    res.end(readFileSync(p));
  } else {
    res.writeHead(404);
    res.end();
  }
}).listen(4789);

const only = process.argv.slice(2);
const pages = readdirSync(OUT).filter((f) => f.endsWith(".html") && (only.length === 0 || only.some((o) => f.startsWith(o))));
const sizes = [["iphone", 390, 844], ["android", 360, 800], ["tablet", 768, 1024], ["desktop", 1440, 900]];
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const report = [];
for (const [label, w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const f of pages) {
    await page.goto(`http://localhost:4789/${f}`, { waitUntil: "load" });
    const r = await page.evaluate(() => {
      const over = document.documentElement.scrollWidth - window.innerWidth;
      const culprits = over > 0 ? [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1 && getComputedStyle(el).position !== "fixed").slice(0, 3).map((el) => el.tagName + "." + String(el.className).slice(0, 60)) : [];
      const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute("src"));
      return { over, culprits, broken };
    });
    if (r.over > 0 || r.broken.length) report.push(`${label} ${f}: overflow=${r.over}px ${r.culprits.join(", ")} broken=${r.broken.join(",")}`);
    if (["iphone", "desktop"].includes(label) || only.length) await page.screenshot({ path: join(SHOTS, `${f.replace(".html", "")}-${label}.png`), fullPage: true });
  }
  await ctx.close();
}
await browser.close();
server.close();
console.log(report.length ? report.join("\n") : "No horizontal overflow or broken images at 360/390/768/1440px.");
