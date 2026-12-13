#!/usr/bin/env node
/**
 * Idempotent Cloudflare bootstrap used by the deploy workflow.
 *  - creates D1 `styleai-db`, R2 `styleai-media` + `styleai-private`, Queues `styleai-tryon` (+ DLQ) if missing
 *  - writes the real D1 database_id into both wrangler configs (in the CI checkout only)
 *  - sets SESSION_SECRET / IP_HASH_SALT once (random), ADMIN_BOOTSTRAP_EMAIL if provided
 *  - sets APP_URL / APP_ENV vars
 * Needs CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID in the environment.
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: ["pipe", "pipe", "pipe"], encoding: "utf8", ...opts });
const tryRun = (cmd) => {
  try {
    return sh(cmd);
  } catch (e) {
    const out = `${e.stdout ?? ""}${e.stderr ?? ""}`;
    if (/already exists|already taken|10004|11009|already in use/i.test(out)) return out;
    throw new Error(`${cmd}\n${out}`);
  }
};

const APP_URL = process.env.APP_URL || "";

// 1) D1
let db = JSON.parse(sh("npx wrangler d1 list --json")).find((d) => d.name === "styleai-db");
if (!db) {
  console.log("Creating D1 styleai-db");
  tryRun("npx wrangler d1 create styleai-db");
  db = JSON.parse(sh("npx wrangler d1 list --json")).find((d) => d.name === "styleai-db");
}
const dbId = db.uuid ?? db.database_id;
console.log(`D1 styleai-db = ${dbId}`);

// 2) R2 + Queues
for (const b of ["styleai-media", "styleai-private"]) tryRun(`npx wrangler r2 bucket create ${b}`);
for (const q of ["styleai-tryon", "styleai-tryon-dlq"]) tryRun(`npx wrangler queues create ${q}`);

// 3) Patch configs (CI checkout only)
for (const f of ["wrangler.d1.jsonc", "workers/tryon-worker/wrangler.jsonc", "cloudflare.config.ts"]) {
  let s = readFileSync(f, "utf8").replace(/00000000-0000-0000-0000-000000000000/g, dbId);
  if (APP_URL) s = s.replace(/"APP_URL":\s*"[^"]*"/, `"APP_URL": "${APP_URL}"`);
  s = s.replace(/"APP_ENV":\s*"[^"]*"/, `"APP_ENV": "production"`);
  s = s.replace(/APP_ENV: bindings\.text\("[^"]*"\)/, `APP_ENV: bindings.text("production")`);
  if (APP_URL) s = s.replace(/APP_URL: bindings\.text\("[^"]*"\)/, `APP_URL: bindings.text("${APP_URL}")`);
  writeFileSync(f, s);
}

// 4) Secrets (only set the random ones the first time)
const existing = (() => {
  try {
    return JSON.parse(sh("npx wrangler secret list --name styleai-web --format json")).map((s) => s.name);
  } catch {
    return [];
  }
})();
const put = (name, value, worker = "styleai-web") => sh(`npx wrangler secret put ${name} --name ${worker}`, { input: value });
for (const name of ["SESSION_SECRET", "IP_HASH_SALT"]) {
  if (!existing.includes(name)) {
    console.log(`Setting ${name}`);
    try {
      put(name, randomBytes(32).toString("hex"));
    } catch (e) {
      console.log(`(will retry after first deploy) ${name}: ${String(e).slice(0, 200)}`);
    }
  }
}
if (process.env.ADMIN_BOOTSTRAP_EMAIL) put("ADMIN_BOOTSTRAP_EMAIL", process.env.ADMIN_BOOTSTRAP_EMAIL);
if (process.env.TURNSTILE_SECRET_KEY) put("TURNSTILE_SECRET_KEY", process.env.TURNSTILE_SECRET_KEY);

// 5) Is the catalogue empty? (deploy workflow decides whether to load demo data)
const count = sh(`npx wrangler d1 execute styleai-db --remote -c wrangler.d1.jsonc --json --command "SELECT COUNT(*) AS n FROM sqlite_master WHERE name='products'"`);
console.log(`::notice::bootstrap done (db ${dbId}) ${count.includes('"n": 1') ? "products table exists" : "fresh database"}`);
