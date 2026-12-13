import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as rawAuth from "../src/server/handlers/auth";
import { hashPassword, verifyPassword } from "../src/server/crypto";
import { cookieFrom, makeCtx, makeEnv, req, safe, signUp } from "./support/env";

const { login, logout, me, register } = safe(rawAuth);

const good = { name: "Ravi", email: "Ravi@Example.com", password: "Correct-h0rse", acceptTerms: true };

describe("password hashing", () => {
  it("verifies correct and rejects wrong passwords", async () => {
    const h = await hashPassword("s3cret-pass", 1000);
    assert.match(h, /^pbkdf2\$sha256\$1000\$/);
    assert.equal(await verifyPassword("s3cret-pass", h), true);
    assert.equal(await verifyPassword("wrong", h), false);
    assert.equal(await verifyPassword("x", "garbage"), false);
  });
});

describe("auth flow", () => {
  it("registers, sets a secure-ish HttpOnly cookie, and normalises email", async () => {
    const ctx = makeCtx(makeEnv({ seed: false }));
    const res = await register(req("POST", "/api/auth/register", { body: good }), ctx, {});
    assert.equal(res.status, 201);
    const sc = res.headers.get("set-cookie")!;
    assert.match(sc, /HttpOnly/);
    assert.match(sc, /SameSite=Lax/);
    const row = await ctx.env.DB.prepare("SELECT email, password_hash FROM users").first<{ email: string; password_hash: string }>();
    assert.equal(row!.email, "ravi@example.com");
    assert.ok(!row!.password_hash.includes("Correct-h0rse"));
    const meRes = await me(req("GET", "/api/auth/me", { cookie: cookieFrom(res) }), ctx, {});
    assert.equal(((await meRes.json()) as { user: { email: string } }).user.email, "ravi@example.com");
  });

  it("rejects duplicate emails, weak passwords and missing consent", async () => {
    const ctx = makeCtx(makeEnv({ seed: false }));
    await register(req("POST", "/x", { body: good }), ctx, {});
    assert.equal((await register(req("POST", "/x", { body: good }), ctx, {})).status, 409);
    const weak = await register(req("POST", "/x", { body: { ...good, email: "a@b.co", password: "short" } }), ctx, {});
    assert.equal(weak.status, 422);
    const noTerms = await register(req("POST", "/x", { body: { ...good, email: "c@d.co", acceptTerms: false } }), ctx, {});
    assert.equal(noTerms.status, 422);
    const err = (await noTerms.json()) as { error: { details: { fields: Record<string, string> } } };
    assert.ok(err.error.details.fields.acceptTerms);
  });

  it("blocks cross-site POSTs (CSRF)", async () => {
    const ctx = makeCtx(makeEnv({ seed: false }));
    assert.equal((await register(req("POST", "/x", { body: good, origin: "https://evil.example" }), ctx, {})).status, 403);
    assert.equal((await register(req("POST", "/x", { body: good, origin: null }), ctx, {})).status, 403);
  });

  it("logs in with correct password only, with a generic error", async () => {
    const ctx = makeCtx(makeEnv({ seed: false }));
    await register(req("POST", "/x", { body: good }), ctx, {});
    const bad = await login(req("POST", "/x", { body: { email: good.email, password: "nope-nope-1" } }), ctx, {});
    assert.equal(bad.status, 401);
    const unknown = await login(req("POST", "/x", { body: { email: "who@x.com", password: "nope-nope-1" } }), ctx, {});
    assert.equal(unknown.status, 401);
    assert.deepEqual(await bad.json(), await unknown.json());
    const ok = await login(req("POST", "/x", { body: { email: "RAVI@example.com", password: good.password } }), ctx, {});
    assert.equal(ok.status, 200);
  });

  it("logout invalidates the session server-side", async () => {
    const ctx = makeCtx(makeEnv({ seed: false }));
    const { cookie } = await signUp(ctx);
    await logout(req("POST", "/api/auth/logout", { cookie }), ctx, {});
    const res = await me(req("GET", "/api/auth/me", { cookie }), ctx, {});
    assert.equal(((await res.json()) as { user: unknown }).user, null);
  });

  it("expired sessions are rejected", async () => {
    const env = makeEnv({ seed: false });
    const { cookie } = await signUp(makeCtx(env));
    const future = makeCtx(env, () => new Date(Date.now() + 31 * 86_400_000));
    const res = await me(req("GET", "/api/auth/me", { cookie }), future, {});
    assert.equal(((await res.json()) as { user: unknown }).user, null);
  });

  it("bootstraps the first admin only from the configured email", async () => {
    const env = makeEnv({ seed: false, overrides: { ADMIN_BOOTSTRAP_EMAIL: "boss@styleai.in" } });
    const ctx = makeCtx(env);
    await signUp(ctx, "boss@styleai.in");
    await signUp(ctx, "other@styleai.in");
    const admins = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_users").first<{ n: number }>();
    assert.equal(admins!.n, 1);
  });

  it("enforces Turnstile when a secret is configured", async () => {
    const ctx = makeCtx(makeEnv({ seed: false, overrides: { TURNSTILE_SECRET_KEY: "secret" } }));
    const res = await register(req("POST", "/x", { body: good }), ctx, {});
    assert.equal(res.status, 400);
    assert.equal(((await res.json()) as { error: { code: string } }).error.code, "turnstile_required");
  });
});
