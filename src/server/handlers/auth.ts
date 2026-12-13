import { ApiError, assertSameOrigin, json, parseBody } from "../http";
import { hashIterations, hashPassword, targetIterations, uuid, verifyPassword } from "../crypto";
import { clearSessionCookie, createSession, destroySession, getUser, isSecure, readCookie, SESSION_COOKIE, sessionCookie } from "../auth";
import { rateLimit, verifyTurnstile } from "../guards";
import { audit } from "../audit";
import { loginSchema, registerSchema } from "../validation";
import type { Handler } from "../route";

// Pre-computed hash so login timing doesn't reveal whether an email exists.
let dummyHash: Promise<string> | null = null;

export const register: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  await rateLimit(req, ctx, "auth");
  const body = await parseBody(req, registerSchema);
  await verifyTurnstile(req, ctx, body.turnstileToken);

  const exists = await ctx.env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(body.email).first();
  if (exists) throw new ApiError(409, "email_taken", "An account with this email already exists. Try logging in.");

  const id = uuid();
  const db = ctx.env.DB;
  const stmts = [
    db.prepare("INSERT INTO users (id, email, password_hash, name) VALUES (?, ?, ?, ?)").bind(id, body.email, await hashPassword(body.password, targetIterations(ctx.env.PBKDF2_ITERATIONS)), body.name),
    db.prepare("INSERT INTO user_profiles (user_id, display_name) VALUES (?, ?)").bind(id, body.name),
    db.prepare("INSERT INTO user_preferences (user_id, photo_retention_hours) VALUES (?, ?)").bind(id, Number(ctx.env.PHOTO_RETENTION_HOURS ?? 24)),
    db.prepare("INSERT INTO wishlists (user_id) VALUES (?)").bind(id),
  ];
  // Bootstrap the very first admin from a configured email — only if no admin exists yet.
  if (ctx.env.ADMIN_BOOTSTRAP_EMAIL && ctx.env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase() === body.email) {
    stmts.push(db.prepare("INSERT INTO admin_users (user_id, role) SELECT ?, 'admin' WHERE NOT EXISTS (SELECT 1 FROM admin_users)").bind(id));
  }
  await db.batch(stmts);
  await audit(req, ctx, id, "user.register", "user", id);

  const { token, expires } = await createSession(ctx, id, req.headers.get("user-agent"));
  return json({ user: { id, email: body.email, name: body.name } }, { status: 201, headers: { "set-cookie": sessionCookie(token, expires, isSecure(ctx)) } });
};

export const login: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  await rateLimit(req, ctx, "auth");
  const body = await parseBody(req, loginSchema);
  await verifyTurnstile(req, ctx, body.turnstileToken);

  const user = await ctx.env.DB.prepare("SELECT id, name, email, password_hash, status FROM users WHERE email = ?")
    .bind(body.email)
    .first<{ id: string; name: string; email: string; password_hash: string; status: string }>();
  const iterations = targetIterations(ctx.env.PBKDF2_ITERATIONS);
  dummyHash ??= hashPassword("timing-equaliser-not-a-real-password", iterations);
  const ok = await verifyPassword(body.password, user?.password_hash ?? (await dummyHash));
  if (!user || !ok || user.status !== "active") {
    throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
  }
  await ctx.env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(ctx.now().toISOString(), user.id).run();
  // Transparently upgrade the stored hash when the configured work factor changes (e.g. after moving to Workers Paid).
  if (hashIterations(user.password_hash) !== iterations) {
    await ctx.env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(body.password, iterations), user.id).run();
  }
  const { token, expires } = await createSession(ctx, user.id, req.headers.get("user-agent"));
  return json({ user: { id: user.id, email: user.email, name: user.name } }, { headers: { "set-cookie": sessionCookie(token, expires, isSecure(ctx)) } });
};

export const logout: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  await destroySession(ctx.env.DB, readCookie(req.headers.get("cookie"), SESSION_COOKIE));
  return json({ ok: true }, { headers: { "set-cookie": clearSessionCookie(isSecure(ctx)) } });
};

export const me: Handler = async (req, ctx) => {
  const user = await getUser(req, ctx);
  return json({ user });
};
