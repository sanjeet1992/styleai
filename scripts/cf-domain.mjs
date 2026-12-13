#!/usr/bin/env node
/**
 * Attach a custom domain (Workers Custom Domain) to the web Worker. Cloudflare creates the DNS record
 * and certificate. Needs CLOUDFLARE_API_TOKEN with: Zone → Zone: Read, Zone → DNS: Edit, Account → Workers Scripts: Edit.
 * Usage: DOMAIN=minalstyleai.neetpaths.com node scripts/cf-domain.mjs
 */
const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, DOMAIN: hostname, WORKER = "styleai-web" } = process.env;
if (!token || !account || !hostname) throw new Error("CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and DOMAIN are required");
const api = async (method, path, body) => {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok && json.success !== false, status: res.status, json };
};
const explain = (r) => (r.json.errors ?? []).map((e) => `${e.code}: ${e.message}`).join("; ") || `HTTP ${r.status}`;

// 1) find the zone (try the apex of the hostname, then parents)
const parts = hostname.split(".");
let zone = null;
for (let i = 1; i < parts.length - 1 && !zone; i++) {
  const name = parts.slice(i).join(".");
  const r = await api("GET", `/zones?name=${name}&account.id=${account}`);
  if (!r.ok) {
    console.log(`::error::Cannot read zones (${explain(r)}). Add "Zone → Zone: Read" and "Zone → DNS: Edit" for ${name} to the API token.`);
    process.exit(1);
  }
  zone = r.json.result?.[0] ?? null;
}
if (!zone) {
  console.log(`::error::No Cloudflare zone found for ${hostname} in this account. Add the domain to this Cloudflare account first (or use the account that owns it).`);
  process.exit(1);
}
console.log(`Zone ${zone.name} (${zone.id}) status=${zone.status}`);

// 2) attach the Worker custom domain (idempotent PUT)
const r = await api("PUT", `/accounts/${account}/workers/domains`, { environment: "production", hostname, service: WORKER, zone_id: zone.id });
if (!r.ok) {
  const msg = explain(r);
  if (/already exists|DNS record/i.test(msg)) {
    console.log(`::error::${hostname} already has a DNS record (${msg}). Delete that record in Cloudflare DNS, then re-run.`);
  } else {
    console.log(`::error::Attaching ${hostname} failed (${msg}). The token needs "Workers Scripts: Edit" (account) and "DNS: Edit" (zone).`);
  }
  process.exit(1);
}
console.log(`✅ ${hostname} → Worker ${WORKER}. Certificate issuance can take a few minutes.`);
