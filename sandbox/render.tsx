/**
 * Offline SSR harness: renders every route with real React 19 + the SQLite D1 double,
 * builds Tailwind CSS from source, and writes static HTML to sandbox/out/.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, cpSync } from "node:fs";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";
import { renderToString } from "react-dom/server";
import { compile } from "tailwindcss";
import { env } from "./shims/cf";
import { makeCtx, signUp } from "../tests/support/env";
import { NotFoundError, RedirectError } from "./shims/next/navigation";

const require = createRequire(import.meta.url);
const ROOT = new URL("..", import.meta.url).pathname;
const OUT = join(ROOT, "sandbox/out");
mkdirSync(OUT, { recursive: true });

async function buildCss(): Promise<string> {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx?|css)$/.test(f)) files.push(p);
    }
  };
  walk(join(ROOT, "app"));
  walk(join(ROOT, "src"));
  const candidates = new Set<string>();
  for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/[^\s"'`{}<>()]+/g)) candidates.add(m[0]);
  const twDir = dirname(require.resolve("tailwindcss/package.json"));
  const compiler = await compile(readFileSync(join(ROOT, "app/globals.css"), "utf8"), {
    base: join(ROOT, "app"),
    loadStylesheet: async (id: string, base: string) => {
      const file = id === "tailwindcss" ? join(twDir, "index.css") : join(base, id);
      return { content: readFileSync(file, "utf8"), base: dirname(file), path: file };
    },
  } as never);
  return compiler.build([...candidates]);
}

type Mod = { default: (p: unknown) => unknown };
const load = (p: string) => import(join(ROOT, p)) as Promise<Mod>;

async function render(route: string, file: string, params: Record<string, string> = {}, search: Record<string, string> = {}, extraLayout?: string) {
  (globalThis as { __path?: string }).__path = route;
  const page = await load(file);
  let tree: unknown;
  try {
    tree = await page.default({ params: Promise.resolve(params), searchParams: Promise.resolve(search) });
    if (extraLayout) tree = await (await load(extraLayout)).default({ children: tree });
  } catch (e) {
    if (e instanceof RedirectError) return { status: 307, html: `redirect → ${e.url}` };
    if (e instanceof NotFoundError) tree = (await load("app/not-found.tsx")).default({});
    else throw e;
  }
  const layout = await load("app/layout.tsx");
  const html = renderToString((await layout.default({ children: tree })) as never);
  return { status: 200, html };
}

const ROUTES: [name: string, route: string, file: string, params?: Record<string, string>, search?: Record<string, string>, layout?: string][] = [
  ["home", "/", "app/page.tsx"],
  ["explore", "/explore", "app/explore/page.tsx"],
  ["explore-filtered", "/explore", "app/explore/page.tsx", {}, { category: "jeans", maxPrice: "3000", sort: "price_asc" }],
  ["men", "/men", "app/men/page.tsx"],
  ["women", "/women", "app/women/page.tsx"],
  ["unisex", "/unisex", "app/unisex/page.tsx"],
  ["products", "/products", "app/products/page.tsx", {}, { page: "2" }],
  ["brands", "/brands", "app/brands/page.tsx"],
  ["brand", "/brands/veda-loom", "app/brands/[slug]/page.tsx", { slug: "veda-loom" }],
  ["product", "/products/x", "app/products/[slug]/page.tsx", { slug: "linen-camp-collar-shirt-kora" }],
  ["product-404", "/products/nope", "app/products/[slug]/page.tsx", { slug: "nope" }],
  ["try-on", "/try-on", "app/try-on/page.tsx"],
  ["try-on-live", "/try-on/live", "app/try-on/live/page.tsx"],
  ["stylist", "/stylist", "app/stylist/page.tsx"],
  ["outfit-builder", "/outfit-builder", "app/outfit-builder/page.tsx"],
  ["size-guide", "/size-guide", "app/size-guide/page.tsx"],
  ["wishlist", "/wishlist", "app/wishlist/page.tsx"],
  ["register", "/register", "app/register/page.tsx"],
  ["login", "/login", "app/login/page.tsx"],
  ["account", "/account", "app/account/page.tsx"],
  ["measurements", "/account/measurements", "app/account/measurements/page.tsx"],
  ["about", "/about", "app/about/page.tsx"],
  ["contact", "/contact", "app/contact/page.tsx"],
  ["privacy", "/privacy", "app/privacy/page.tsx"],
  ["terms", "/terms", "app/terms/page.tsx"],
  ["affiliate", "/affiliate-disclosure", "app/affiliate-disclosure/page.tsx"],
  ["admin", "/admin", "app/admin/page.tsx", {}, {}, "app/admin/layout.tsx"],
  ["admin-products", "/admin/products", "app/admin/[section]/page.tsx", { section: "products" }, {}, "app/admin/layout.tsx"],
  ["admin-edit", "/admin/brands/1", "app/admin/[section]/[id]/page.tsx", { section: "brands", id: "1" }, {}, "app/admin/layout.tsx"],
  ["admin-imports", "/admin/imports", "app/admin/[section]/page.tsx", { section: "imports" }, {}, "app/admin/layout.tsx"],
  ["edit", "/edits/wedding-outfits-under-5000", "app/edits/[slug]/page.tsx", { slug: "wedding-outfits-under-5000" }],
  ["not-found", "/nope", "app/not-found.tsx"],
];

const css = await buildCss();
writeFileSync(join(OUT, "styles.css"), css);
cpSync(join(ROOT, "public"), join(OUT), { recursive: true });

// Session users for auth-only pages.
const ctx = makeCtx(env);
const guestFirst = new Set(["wishlist", "account", "measurements", "admin"]);
const user = await signUp(ctx, "asha@example.com", "admin");
await env.DB.prepare("INSERT INTO wishlist_items (wishlist_id, product_id) SELECT id, 3 FROM wishlists WHERE user_id = ?").bind(user.id).run();
const token = user.cookie.split("=")[1]!;

const results: string[] = [];
for (const [name, route, file, params, search, layout] of ROUTES) {
  for (const who of guestFirst.has(name) ? ["guest", "user"] : name.startsWith("admin") || ["try-on", "outfit-builder"].includes(name) ? ["user"] : ["guest"]) {
    (globalThis as { __session?: string }).__session = who === "user" ? token : undefined;
    try {
      const { status, html } = await render(route, file, params, search, layout);
      const head = '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="styles.css"></head>';
      const doc = `<!doctype html>${html.replace(/<html([^>]*)>/, `<html$1>${head}`)}`;
      const fname = `${name}${who === "user" && guestFirst.has(name) ? "-user" : ""}.html`;
      if (status === 200) writeFileSync(join(OUT, fname), doc);
      results.push(`${status} ${who.padEnd(5)} ${route} → ${status === 200 ? fname + ` (${Math.round(html.length / 1024)} KB)` : html}`);
    } catch (e) {
      results.push(`ERR ${who.padEnd(5)} ${route} → ${(e as Error).stack?.split("\n").slice(0, 3).join(" | ")}`);
    }
  }
}
console.log(results.join("\n"));
console.log(`CSS ${Math.round(css.length / 1024)} KB`);
