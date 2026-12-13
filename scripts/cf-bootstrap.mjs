#!/usr/bin/env node
/**
 * Idempotent Cloudflare bootstrap used by the deploy workflow — Workers FREE plan friendly (no R2, no card).
 *  - D1 `styleai-db`, KV `styleai-photos` (private photos), Queues `styleai-tryon` (+DLQ) if the account allows
 *  - writes real IDs into cloudflare.config.ts + wrangler configs (CI checkout only)
 *  - sets SESSION_SECRET / IP_HASH_SALT once (random), ADMIN_BOOTSTRAP_EMAIL / TURNSTILE_SECRET_KEY if given
 * Needs CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID. Pass --secrets-only after the first deploy.
 */
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: ["pipe", "pipe", "pipe"], encoding: "utf8", ...opts });
const out = (e) => `${e.stdout ?? ""}${e.stderr ?? ""}`;
const okExists = (e) => /already exists|already taken|10004|11009|already in use|10014/i.test(out(e));
const APP_URL = process.env.APP_URL || "";
const secretsOnly = process.argv.includes("--secrets-only");
const edit = (f, fn) => existsSync(f) && writeFileSync(f, fn(readFileSync(f, "utf8")));

if (!secretsOnly) {
  // 1) D1
  const findDb = () => JSON.parse(sh("npx wrangler d1 list --json")).find((d) => d.name === "styleai-db");
  let db = findDb();
  if (!db) {
    console.log("Creating D1 styleai-db");
    sh("npx wrangler d1 create styleai-db");
    db = findDb();
  }
  const dbId = db.uuid ?? db.database_id;
  console.log(`D1 styleai-db = ${dbId}`);

  // 2) KV for private photos
  const findKv = () => JSON.parse(sh("npx wrangler kv namespace list")).find((n) => n.title === "styleai-photos" || n.title.endsWith("styleai-photos"));
  let kv = findKv();
  if (!kv) {
    console.log("Creating KV styleai-photos");
    try {
      sh("npx wrangler kv namespace create styleai-photos");
    } catch (e) {
      if (!okExists(e)) throw new Error(out(e));
    }
    kv = findKv();
  }
  console.log(`KV styleai-photos = ${kv.id}`);

  // Let Cloudflare's own converter write the KV binding line (exact cloudflare.config.ts syntax).
  let kvLine = `PHOTOS_KV: bindings.kv({ id: "${kv.id}" }),`;
  try {
    const dir = mkdtempSync(join(tmpdir(), "cfkv-"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "kvprobe", private: true, type: "module" }));
    writeFileSync(join(dir, "index.js"), "export default { fetch() { return new Response('ok') } }");
    writeFileSync(join(dir, "wrangler.json"), JSON.stringify({ name: "kvprobe", main: "index.js", compatibility_date: "2026-12-01", kv_namespaces: [{ binding: "PHOTOS_KV", id: kv.id }] }));
    sh("npx --yes cf migrate --force", { cwd: dir });
    const gen = readFileSync(join(dir, "cloudflare.config.ts"), "utf8").match(/PHOTOS_KV:\s*bindings\.kv\([\s\S]*?\),/);
    if (gen) kvLine = gen[0].replace(/\s+/g, " ");
  } catch (e) {
    console.log(`(kv converter probe failed, using fallback syntax) ${String(e).slice(0, 200)}`);
  }
  console.log(`KV binding: ${kvLine}`);

  // 3) Queues (free plan supports them; if the account refuses, fall back to inline processing)
  let queuesOk = true;
  for (const q of ["styleai-tryon", "styleai-tryon-dlq"]) {
    try {
      sh(`npx wrangler queues create ${q}`);
    } catch (e) {
      if (!okExists(e)) {
        queuesOk = false;
        console.log(`::warning::Queue ${q} unavailable — try-on will process inline. ${out(e).slice(0, 200)}`);
      }
    }
  }

  // 4) Patch configs in the CI checkout
  edit("cloudflare.config.ts", (s) => {
    s = s.replace(/00000000-0000-0000-0000-000000000000/g, dbId).replace(/PHOTOS_KV: bindings\.kv\(\{[^}]*\}\),/, kvLine);
    s = s.replace(/APP_ENV: bindings\.text\("[^"]*"\)/, `APP_ENV: bindings.text("production")`);
    if (APP_URL) s = s.replace(/APP_URL: bindings\.text\("[^"]*"\)/, `APP_URL: bindings.text("${APP_URL}")`);
    if (!queuesOk) s = s.replace(/\s*TRYON_QUEUE: bindings\.queue\(\{[\s\S]*?\}\),/, "");
    return s;
  });
  for (const f of ["wrangler.d1.jsonc", "workers/tryon-worker/wrangler.jsonc"]) {
    edit(f, (s) => {
      s = s.replace(/00000000-0000-0000-0000-000000000000/g, dbId).replace(/__KV_ID__/g, kv.id).replace(/"APP_ENV":\s*"[^"]*"/, `"APP_ENV": "production"`);
      if (APP_URL) s = s.replace(/"APP_URL":\s*"[^"]*"/, `"APP_URL": "${APP_URL}"`);
      if (!queuesOk) s = s.replace(/\s*"queues":\s*\{[\s\S]*?\]\s*\},/, "");
      return s;
    });
  }
  writeFileSync(".bootstrap.json", JSON.stringify({ dbId, kvId: kv.id, queuesOk }));
}

// 5) Secrets (worker must exist; first run before deploy may fail — the workflow re-runs with --secrets-only)
const put = (name, value, worker = "styleai-web") => sh(`npx wrangler secret put ${name} --name ${worker}`, { input: value });
let existing = [];
try {
  existing = JSON.parse(sh("npx wrangler secret list --name styleai-web --format json")).map((s) => s.name);
} catch {
  console.log("styleai-web not deployed yet — secrets will be set after deploy");
  process.exit(0);
}
for (const name of ["SESSION_SECRET", "IP_HASH_SALT"]) if (!existing.includes(name)) put(name, randomBytes(32).toString("hex"));
if (process.env.ADMIN_BOOTSTRAP_EMAIL) put("ADMIN_BOOTSTRAP_EMAIL", process.env.ADMIN_BOOTSTRAP_EMAIL);
if (process.env.TURNSTILE_SECRET_KEY) put("TURNSTILE_SECRET_KEY", process.env.TURNSTILE_SECRET_KEY);
console.log("Secrets OK");
